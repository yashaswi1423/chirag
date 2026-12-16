/**
 * CollectionScreen — FARMER only. Full 4-step harvest wizard.
 *
 * Step 1: Geo-Tagged Photo Capture
 *   - Camera or gallery; the server's AI model checks at once that it shows a plant
 *   - GPS read when the photo is chosen
 *   - Geo-Commitment Hash: SHA-256(imageHash + GPS + timestamp + farmerId)
 *   - Anomaly check: mock GPS
 *
 * Step 2: Verification results
 *   - Plant / not-a-plant verdict (real model, services/ml). It does not identify species.
 *   - Duplicate photo check against earlier batches (perceptual hash)
 *   - Rough location check; the server does the real zone check on submit
 *   - If the check could not run (offline), the photo is checked during sync
 *
 * Step 3: Sustainability & Harvest Inputs
 *   - Eco-practice checklist (5 items)
 *   - Real-time incentive calculator
 *
 * Step 4: Offline Receipt & Dual-Mode Sync
 *   - QR code batch receipt
 *   - SMS compressed sync for 2G
 *   - Full sync for WiFi/4G
 */
import React, { useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Switch, Dimensions, Image, Modal,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { uuidv4, getOrCreateKeyPair, signPayload, encodeToSmsSegments, sha256Hex } from '../crypto';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../hooks/useLocation';
import { useConnectivity } from '../hooks/useConnectivity';
import { useLang } from '../context/LanguageContext';
import { enqueue } from '../db/queue';
import { ingest, sendSmsSegments } from '../api/client';
import { checkPhoto, loadPhoto, photoProblemKey, type Photo, type PhotoCheck } from '../api/photo';

const G = '#1a7a4a';
const W = Dimensions.get('window').width;

// ─── Constants ────────────────────────────────────────────────────────────────

const SPECIES_LIST = [
  { name: 'Ashwagandha',  sci: 'Withania somnifera' },
  { name: 'Tulsi',        sci: 'Ocimum tenuiflorum' },
  { name: 'Shatavari',    sci: 'Asparagus racemosus' },
  { name: 'Brahmi',       sci: 'Bacopa monnieri' },
  { name: 'Neem',         sci: 'Azadirachta indica' },
];

const HARVEST_METHODS = [
  { key: 'cultivated',                 label: '🌾 Cultivated' },
  { key: 'organic_cultivated',         label: '🌿 Organic Cultivated' },
  { key: 'sustainable_wild_collection',label: '🌲 Sustainable Wild' },
  { key: 'wild_collection',            label: '🍃 Wild Collection' },
];

const HARVEST_STATES = ['Fresh / Raw', 'Shade-Dried', 'Cleaned'];

interface EcoPractice {
  key: string;
  icon: string;
  label: string;
  options: string[];
  goodOption: string;   // the option that earns points
  points: number;
}

const ECO_PRACTICES: EcoPractice[] = [
  {
    key:        'chemical_free',
    icon:       '🌿',
    label:      'Chemical-Free Cultivation',
    options:    ['No Synthetic Pesticides/Fertilizers', 'Uses Chemicals'],
    goodOption: 'No Synthetic Pesticides/Fertilizers',
    points:     20,
  },
  {
    key:        'water_conservation',
    icon:       '💧',
    label:      'Water Conservation',
    options:    ['Rainfed / Drip / Mulching', 'Flood Irrigation'],
    goodOption: 'Rainfed / Drip / Mulching',
    points:     20,
  },
  {
    key:        'biodiversity',
    icon:       '🌱',
    label:      'Biodiversity & Regenerative',
    options:    ['Partial Harvest (Plant Left Alive)', 'Full Uprooting'],
    goodOption: 'Partial Harvest (Plant Left Alive)',
    points:     20,
  },
  {
    key:        'fair_labor',
    icon:       '👨‍👩‍👧',
    label:      'Ethical Labor',
    options:    ['Fair Wage / Family Farm', 'Unknown / Not Compliant'],
    goodOption: 'Fair Wage / Family Farm',
    points:     20,
  },
  {
    key:        'organic_compost',
    icon:       '♻️',
    label:      'Organic Compost Only',
    options:    ['Organic Compost Only', 'Chemical Fertilizer'],
    goodOption: 'Organic Compost Only',
    points:     20,
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function computeSustainabilityScore(ecoPracticeSelections: Record<string, string>): number {
  return ECO_PRACTICES.reduce((acc, p) => {
    return acc + (ecoPracticeSelections[p.key] === p.goodOption ? p.points : 0);
  }, 0);
}

function computeMultiplier(score: number): number {
  if (score >= 100) return 1.5;
  if (score >= 80)  return 1.3;
  if (score >= 60)  return 1.15;
  if (score >= 40)  return 1.05;
  return 1.0;
}

/** Rough on-device check only; the server tests the real collection-zone polygons. */
function isRoughlyInIndia(lat: number, lng: number): boolean {
  return lat >= 8 && lat <= 37 && lng >= 68 && lng <= 97;
}

// ─── Step Header ──────────────────────────────────────────────────────────────

function StepHeader({ step, total, title }: { step: number; total: number; title: string }) {
  return (
    <View style={stepStyles.container}>
      <View style={stepStyles.dots}>
        {Array.from({ length: total }).map((_, i) => (
          <View
            key={i}
            style={[stepStyles.dot, i < step && stepStyles.dotDone, i === step - 1 && stepStyles.dotActive]}
          />
        ))}
      </View>
      <Text style={stepStyles.title}>Step {step}/{total}: {title}</Text>
    </View>
  );
}

const stepStyles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  dots:      { flexDirection: 'row', gap: 6, marginBottom: 6 },
  dot:       { width: 10, height: 10, borderRadius: 5, backgroundColor: '#ddd' },
  dotActive: { backgroundColor: G, width: 24 },
  dotDone:   { backgroundColor: '#a8d5b5' },
  title:     { fontSize: 16, fontWeight: '700', color: '#333' },
});

// ─── Main Component ───────────────────────────────────────────────────────────

export default function CollectionScreen() {
  const { token, userId } = useAuth();
  const { location, loading: gpsLoading, error: gpsError, capture } = useLocation();
  const connectivity = useConnectivity();
  const { t } = useLang();

  // Wizard state
  const [step, setStep] = useState(1);

  // Step 1
  const [photoTaken, setPhotoTaken]       = useState(false);
  const [photoUri, setPhotoUri]           = useState<string | null>(null);
  const [photoSource, setPhotoSource]     = useState<'camera' | 'gallery' | null>(null);
  const [showPicker, setShowPicker]       = useState(false);
  const [geoHash, setGeoHash]             = useState<string | null>(null);
  const [captureTime, setCaptureTime]     = useState<string | null>(null);
  const [anomalyWarning, setAnomalyWarning] = useState<string | null>(null);

  const [notice, setNotice]               = useState<string | null>(null);
  const [photo, setPhoto]                 = useState<Photo | null>(null);
  const [photoCheck, setPhotoCheck]       = useState<PhotoCheck | null>(null); // null while checking
  const captureId                         = useRef(0); // ignores results for a photo since replaced

  // Step 3
  const [batchId]                         = useState(() => `batch-${uuidv4().slice(0, 8)}`);
  const [species, setSpecies]             = useState(SPECIES_LIST[0]!.sci);
  const [massKg, setMassKg]               = useState('');
  const [harvestState, setHarvestState]   = useState(HARVEST_STATES[0]!);
  const [method, setMethod]               = useState(HARVEST_METHODS[0]!.key);
  const [ecoSelections, setEcoSelections] = useState<Record<string, string>>(() =>
    Object.fromEntries(ECO_PRACTICES.map(p => [p.key, p.goodOption]))
  );
  const [useIoT, setUseIoT]               = useState(false);

  // Step 4
  const [submitting, setSubmitting]       = useState(false);
  const [submitResult, setSubmitResult]   = useState<string | null>(null);
  const [submitted, setSubmitted]         = useState(false);
  const [smsSegments, setSmsSegments]     = useState<string[]>([]);

  // ── Computed ──

  const ecoScore    = computeSustainabilityScore(ecoSelections);
  const multiplier  = computeMultiplier(ecoScore);
  const basePrice   = 450;
  const bonusPerKg  = Math.round(basePrice * (multiplier - 1));
  const massNum     = parseFloat(massKg) || 0;
  const totalBonus  = Math.round(bonusPerKg * massNum);

  const photoProblem = photoCheck ? photoProblemKey(photoCheck) : null;
  const verdict      = photoCheck?.kind === 'verdict' ? photoCheck.verdict : null;
  const photoReady   = photoTaken && photoCheck !== null && photoProblem === null;
  const inIndia      = location ? isRoughlyInIndia(location.lat, location.lng) : false;

  // ── Step 1 handlers ──

  /** Opens the source-choice sheet: Camera or Gallery */
  function onPressUploadPic() {
    setNotice(null);
    setShowPicker(true);
  }

  /** Option A — open the device camera */
  async function handleCamera() {
    setShowPicker(false);

    // Request camera permission (native); on web the browser handles it
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setNotice('Camera access is required to take a photo.');
        return;
      }
    } catch { /* web — browser prompts automatically */ }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
      aspect: [4, 3],
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      await completeCapture(result.assets[0].uri, 'camera');
    }
  }

  /** Option B — pick from the gallery */
  async function handleGallery() {
    setShowPicker(false);

    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setNotice('Gallery access is required to pick a photo.');
        return;
      }
    } catch { /* web — browser file input handles it */ }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
      aspect: [4, 3],
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      await completeCapture(result.assets[0].uri, 'gallery');
    }
  }

  function resetPhoto() {
    captureId.current++;
    setPhotoTaken(false);
    setPhotoUri(null);
    setPhotoSource(null);
    setPhoto(null);
    setPhotoCheck(null);
    setGeoHash(null);
    setAnomalyWarning(null);
    setNotice(null);
  }

  /** Shared: check the photo shows a plant, lock GPS, compute the Geo-Commitment Hash */
  async function completeCapture(uri: string, source: 'camera' | 'gallery') {
    resetPhoto();
    const id = captureId.current;
    const ts = new Date().toISOString();
    setPhotoUri(uri);
    setPhotoSource(source);

    try {
      const picked = await loadPhoto(uri);
      const locating = capture();
      const check = await checkPhoto(picked.blob, token, batchId);
      if (id !== captureId.current) return;
      setPhoto(picked);
      setPhotoCheck(check); // show the verdict without waiting for GPS
      if (photoProblemKey(check)) return;

      const loc = await locating;
      if (id !== captureId.current) return;
      if (!loc) {
        setNotice('Location is needed to record the harvest. Turn on GPS, then choose the photo again.');
        return;
      }
      setAnomalyWarning(loc.device_mock_location_flag ? '⚠️ Mock location detected. Batch will be flagged.' : null);

      // Geo-Commitment Hash: SHA-256(imageHash + GPS + timestamp + farmerID)
      const hash = await sha256Hex(`${picked.sha256}|${loc.lat}|${loc.lng}|${ts}|${userId ?? 'anon'}`);
      if (id !== captureId.current) return;
      setCaptureTime(ts);
      setGeoHash(hash);
      setPhotoTaken(true);
    } catch {
      if (id !== captureId.current) return;
      resetPhoto();
      setNotice('The photo could not be opened. Please try another one.');
    }
  }

  // ── Step 4 handlers ──

  async function buildEnvelope() {
    if (!location || !photo) { setSubmitResult('❌ Photo and GPS location are required'); return null; }
    const mass = parseFloat(massKg);
    if (isNaN(mass) || mass <= 0) { setSubmitResult('❌ Enter a valid mass'); return null; }

    const kp = await getOrCreateKeyPair();
    const payload = {
      stage:          'COLLECTION',
      batchId,
      actorId:        userId ?? 'unknown',
      timestamp:      captureTime ?? new Date().toISOString(),
      species,
      mass_kg:        mass,
      harvest_method: method,
      harvest_state:  harvestState,
      geo:            location,
      geo_commitment_hash: geoHash,
      image_sha256:   photo.sha256,
      eco_practices:  ecoSelections,
      sustainability_score_client: ecoScore,
      ...(useIoT ? {
        sensor: {
          temp_celsius: parseFloat((22 + Math.random() * 8).toFixed(1)),
          humidity_pct: parseFloat((55 + Math.random() * 20).toFixed(1)),
          source: 'simulated',
        },
      } : {}),
    };
    return signPayload(payload, kp.privateKey, kp.publicKey);
  }

  async function handleSubmit() {
    setSubmitting(true);
    setSubmitResult(null);
    setSmsSegments([]);
    try {
      const env = await buildEnvelope();
      if (!env) return;

      // A photo that could not be checked earlier must be checked before it can be sent
      let check = photoCheck;
      if (photo && check?.kind === 'pending' && connectivity.mode !== 'offline') {
        check = await checkPhoto(photo.blob, token, batchId);
        setPhotoCheck(check);
        const problem = photoProblemKey(check);
        if (problem) {
          setSubmitResult(`❌ ${t(problem)}`);
          return;
        }
      }
      const uncheckedPhoto = check?.kind === 'pending' ? photo?.blob : undefined;
      const saveToQueue = () => {
        enqueue({ id: uuidv4(), payload: JSON.stringify(env), stage: 'COLLECTION', batch_id: batchId, created_at: new Date().toISOString(), photo: uncheckedPhoto });
        setSubmitted(true);
      };

      // Choose sync mode based on connectivity
      if (connectivity.mode === 'offline' || !token) {
        saveToQueue();
        setSubmitResult('⚫ Offline — batch saved locally. Open Offline Queue to sync when online.');
        return;
      }

      if (connectivity.mode === 'sms') {
        // Compress to SMS. The gateway is simulated and does not record the batch,
        // so the full event is also queued for a normal sync.
        const compact = { ...(env.payload as object), eh: env.eventHash, pk: env.signerPublicKey } as Record<string, unknown>;
        const segs = await encodeToSmsSegments(compact, env.signature);
        setSmsSegments(segs);
        await sendSmsSegments(segs);
        saveToQueue();
        setSubmitResult(`🟡 2G Mode — ${segs.length} SMS segment(s) prepared [SIMULATED]. Batch saved in Offline Queue for full sync.`);
        return;
      }

      if (uncheckedPhoto) {
        saveToQueue();
        setSubmitResult('🟡 Photo check is not available right now. Batch saved in Offline Queue; sync it later.');
        return;
      }

      // Full API sync
      const result = await ingest(env, token);
      if (result.ok) {
        setSubmitted(true);
        setSubmitResult('🟢 Submitted successfully! Full provenance recorded.');
      } else if (result.status === 0) {
        saveToQueue();
        setSubmitResult('📶 Connection lost — saved in Offline Queue for sync.');
      } else {
        setSubmitResult(`❌ Error: ${result.error}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  // ── Render steps ──

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>

      {/* ── STEP 1: Photo & GPS ── */}
      {step === 1 && (
        <>
          <StepHeader step={1} total={4} title={t('capturePhoto') || 'Geo-Tagged Photo Capture'} />

          <View style={styles.cameraBox}>
            {photoUri ? (
              <View style={[styles.cameraSuccess, photoProblem && styles.cameraRejected]}>
                <Image source={{ uri: photoUri }} style={styles.photoPreview} resizeMode="cover" />
                <Text style={styles.photoSourceText}>
                  {photoSource === 'camera' ? '📷 Photo captured via Camera' : '🖼️ Photo selected from Gallery'}
                </Text>

                {/* AI verdict */}
                {!photoCheck && (
                  <View style={styles.verdictRow}>
                    <ActivityIndicator color={G} />
                    <Text style={styles.verdictText}>{t('photoChecking')}</Text>
                  </View>
                )}
                {photoCheck && photoProblem && (
                  <View accessibilityRole="alert" style={styles.verdictBox}>
                    <Text style={styles.verdictBad}>❌ {t(photoProblem)}</Text>
                    {verdict?.status === 'NOT_PLANT' && (
                      <>
                        <Text style={styles.verdictDetail}>{t('looksLike')}: {verdict.label}</Text>
                        <Text style={styles.verdictDetail}>{t('photoNotPlantHelp')}</Text>
                      </>
                    )}
                  </View>
                )}
                {verdict && !photoProblem && (
                  <Text style={styles.cameraSuccessText}>✅ {t('photoIsPlant')} ({t('looksLike')}: {verdict.label})</Text>
                )}
                {photoCheck?.kind === 'pending' && <Text style={styles.warning}>⏳ {t('photoPending')}</Text>}

                <TouchableOpacity onPress={resetPhoto}>
                  <Text style={styles.retakeLink}>↺ {t('chooseAnother')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.cameraBtn} onPress={onPressUploadPic} disabled={gpsLoading}>
                {gpsLoading
                  ? <ActivityIndicator color="#fff" size="large" />
                  : <>
                      <Text style={styles.cameraBtnIcon}>🖼️</Text>
                      <Text style={styles.cameraBtnText}>Upload Pic</Text>
                      <Text style={styles.cameraBtnSub}>Take a photo or pick from gallery</Text>
                    </>}
              </TouchableOpacity>
            )}
          </View>

          {notice && <Text style={styles.error}>{notice}</Text>}
          {gpsError && !photoProblem && <Text style={styles.error}>{gpsError}</Text>}
          {anomalyWarning && <Text style={styles.warning}>{anomalyWarning}</Text>}

          {photoReady && location && (
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>🔒 Geo-Commitment Locked</Text>
              <Text style={styles.infoRow}>📍 {location.lat.toFixed(5)}, {location.lng.toFixed(5)}</Text>
              <Text style={styles.infoRow}>🎯 Accuracy: ±{location.accuracy_m.toFixed(0)}m</Text>
              <Text style={styles.infoRow}>🕐 {captureTime}</Text>
              <Text style={styles.infoRow} numberOfLines={2}>
                🔑 Hash: {geoHash?.slice(0, 32)}...
              </Text>
              <Text style={styles.infoSub}>SHA-256(imageHash + GPS + timestamp + farmerID)</Text>
              {location.device_mock_location_flag && (
                <Text style={styles.warning}>⚠️ Mock location flag active</Text>
              )}
            </View>
          )}

          <TouchableOpacity
            style={[styles.nextBtn, !photoReady && styles.btnDisabled]}
            onPress={() => setStep(2)}
            disabled={!photoReady}
          >
            <Text style={styles.nextBtnText}>Next: AI Verification →</Text>
          </TouchableOpacity>
        </>
      )}

      {/* ── STEP 2: AI Verification ── */}
      {step === 2 && (
        <>
          <StepHeader step={2} total={4} title="AI & Geo Verification" />

          {/* Plant check */}
          <View style={styles.aiCard}>
            <Text style={styles.aiCardTitle}>🌿 Plant Check</Text>
            {verdict ? (
              <>
                <View style={styles.aiRow}>
                  <Text style={styles.aiLabel}>{t('looksLike')}</Text>
                  <Text style={styles.aiValue}>{verdict.label}</Text>
                </View>
                <View style={styles.aiRow}>
                  <Text style={styles.aiLabel}>Plant match</Text>
                  <Text style={[styles.aiValue, { color: G }]}>{Math.round(verdict.plant_score * 100)}% ✅</Text>
                </View>
                <View style={styles.barBg}>
                  <View style={[styles.barFill, { width: `${Math.round(verdict.plant_score * 100)}%`, backgroundColor: G }]} />
                </View>
              </>
            ) : (
              <Text style={styles.warning}>⏳ {t('photoPending')}</Text>
            )}
            <Text style={styles.aiNote}>Confirms the photo shows a plant, not which species. You choose the species next; the lab confirms it.</Text>
          </View>

          {/* Location */}
          <View style={styles.aiCard}>
            <Text style={styles.aiCardTitle}>🗺️ Location Check</Text>
            <View style={styles.aiRow}>
              <Text style={styles.aiLabel}>Within India</Text>
              <Text style={[styles.aiValue, { color: inIndia ? G : '#e74c3c' }]}>{inIndia ? '✅ Yes' : '❌ No'}</Text>
            </View>
            {!inIndia && <Text style={styles.warning}>You can continue, but the batch will be flagged for review.</Text>}
            <Text style={styles.aiNote}>The server checks the approved collection zones when you submit.</Text>
          </View>

          {/* Duplicate photo */}
          {verdict && (
            <View style={styles.aiCard}>
              <Text style={styles.aiCardTitle}>🔍 Duplicate Photo Check</Text>
              <View style={styles.aiRow}>
                <Text style={styles.aiLabel}>Used for another batch</Text>
                <Text style={[styles.aiValue, { color: G }]}>✅ No</Text>
              </View>
            </View>
          )}

          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.backBtn} onPress={() => setStep(1)}>
              <Text style={styles.backBtnText}>← Back</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.nextBtn, { flex: 1 }]} onPress={() => setStep(3)}>
              <Text style={styles.nextBtnText}>Next: Harvest Details →</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* ── STEP 3: Harvest Inputs & Eco-Checklist ── */}
      {step === 3 && (
        <>
          <StepHeader step={3} total={4} title="Harvest Details & Eco-Practices" />

          {/* Species */}
          <Text style={styles.label}>{t('species')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {SPECIES_LIST.map((s) => (
              <TouchableOpacity
                key={s.sci}
                style={[styles.chip, species === s.sci && styles.chipActive]}
                onPress={() => setSpecies(s.sci)}
              >
                <Text style={[styles.chipText, species === s.sci && styles.chipTextActive]}>
                  {s.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Mass + State */}
          <View style={styles.row}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={styles.label}>{t('harvestMass')}</Text>
              <TextInput
                style={styles.input}
                value={massKg}
                onChangeText={setMassKg}
                keyboardType="decimal-pad"
                placeholder="e.g. 15.5"
                placeholderTextColor="#999"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Harvest State</Text>
              {HARVEST_STATES.map(s => (
                <TouchableOpacity key={s} style={[styles.chip, harvestState === s && styles.chipActive, { marginBottom: 4 }]} onPress={() => setHarvestState(s)}>
                  <Text style={[styles.chipText, harvestState === s && styles.chipTextActive]}>{s}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Harvest method */}
          <Text style={styles.label}>{t('harvestMethod')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {HARVEST_METHODS.map((m) => (
              <TouchableOpacity
                key={m.key}
                style={[styles.chip, method === m.key && styles.chipActive]}
                onPress={() => setMethod(m.key)}
              >
                <Text style={[styles.chipText, method === m.key && styles.chipTextActive]}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Eco-Practice Checklist */}
          <Text style={styles.sectionHeader}>🌍 Eco-Practice Checklist</Text>
          {ECO_PRACTICES.map((p) => (
            <View key={p.key} style={styles.ecoItem}>
              <Text style={styles.ecoIcon}>{p.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.ecoLabel}>{p.label}</Text>
                <View style={styles.ecoOptions}>
                  {p.options.map(opt => (
                    <TouchableOpacity
                      key={opt}
                      style={[styles.ecoOpt, ecoSelections[p.key] === opt && (opt === p.goodOption ? styles.ecoOptGood : styles.ecoOptBad)]}
                      onPress={() => setEcoSelections(prev => ({ ...prev, [p.key]: opt }))}
                    >
                      <Text style={[styles.ecoOptText, ecoSelections[p.key] === opt && styles.ecoOptTextActive]}>
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              <Text style={[styles.ecoPoints, ecoSelections[p.key] === p.goodOption ? styles.ecoPointsGood : styles.ecoPointsBad]}>
                {ecoSelections[p.key] === p.goodOption ? `+${p.points}` : '0'}
              </Text>
            </View>
          ))}

          {/* Real-Time Incentive Calculator */}
          <View style={styles.incentiveCard}>
            <Text style={styles.incentiveTitle}>💰 Real-Time Incentive Preview</Text>
            <View style={styles.incentiveRow}>
              <Text style={styles.incentiveLabel}>{t('scoreLabel')}</Text>
              <Text style={[styles.incentiveValue, { color: ecoScore >= 60 ? G : '#e67e22' }]}>{ecoScore}/100</Text>
            </View>
            <View style={styles.incentiveRow}>
              <Text style={styles.incentiveLabel}>{t('multiplierLabel')}</Text>
              <Text style={[styles.incentiveValue, { color: G }]}>{multiplier.toFixed(2)}x</Text>
            </View>
            <View style={styles.incentiveRow}>
              <Text style={styles.incentiveLabel}>Bonus per kg</Text>
              <Text style={styles.incentiveValue}>+₹{bonusPerKg}/kg</Text>
            </View>
            {massNum > 0 && (
              <View style={[styles.incentiveRow, styles.incentiveTotalRow]}>
                <Text style={styles.incentiveTotalLabel}>{t('bonusLabel')}</Text>
                <Text style={styles.incentiveTotalValue}>₹{totalBonus.toLocaleString()}</Text>
              </View>
            )}
            <Text style={styles.incentiveSynth}>Provisional estimate — SYNTHETIC DATA</Text>
          </View>

          {/* IoT Simulator */}
          <View style={styles.row}>
            <Text style={styles.label}>IoT Sensor [SIMULATED]</Text>
            <Switch value={useIoT} onValueChange={setUseIoT} trackColor={{ true: G }} />
          </View>

          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.backBtn} onPress={() => setStep(2)}>
              <Text style={styles.backBtnText}>← Back</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.nextBtn, { flex: 1 }, (!massKg || parseFloat(massKg) <= 0) && styles.btnDisabled]}
              onPress={() => { if (parseFloat(massKg) > 0) setStep(4); }}
              disabled={!massKg || parseFloat(massKg) <= 0}
            >
              <Text style={styles.nextBtnText}>Next: Submit →</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* ── STEP 4: Receipt & Sync ── */}
      {step === 4 && (
        <>
          <StepHeader step={4} total={4} title="Offline Receipt & Sync" />

          {/* Connectivity indicator */}
          <View style={[styles.connBadge, { backgroundColor: connectivity.color }]}>
            <Text style={styles.connText}>{connectivity.emoji} {connectivity.label}</Text>
          </View>

          {/* Batch summary */}
          <View style={styles.receiptCard}>
            <Text style={styles.receiptTitle}>📋 Batch Summary</Text>
            <Text style={styles.receiptRow}>Batch ID: <Text style={styles.receiptMono}>{batchId}</Text></Text>
            <Text style={styles.receiptRow}>Species: {species}</Text>
            <Text style={styles.receiptRow}>Mass: {massKg} kg  •  State: {harvestState}</Text>
            <Text style={styles.receiptRow}>Eco Score: {ecoScore}/100  •  Multiplier: {multiplier.toFixed(2)}x</Text>
            {geoHash && (
              <Text style={styles.receiptRow} numberOfLines={2}>
                Geo-Hash: {geoHash.slice(0, 24)}...
              </Text>
            )}
          </View>

          {/* QR code receipt (simulated) */}
          <View style={styles.qrBox}>
            <Text style={styles.qrTitle}>🔲 Offline QR Receipt</Text>
            <View style={styles.qrSimulated}>
              <Text style={styles.qrEmoji}>▄▄▄▄▄▄▄{'\n'}█ ▄▄▄ █{'\n'}█ ███ █{'\n'}█▄▄▄▄▄█</Text>
              <Text style={styles.qrBatchId}>{batchId}</Text>
            </View>
            <Text style={styles.qrNote}>
              Present this QR at collection center even without internet.{'\n'}
              [In native build, real QR code is generated with signed payload]
            </Text>
          </View>

          {/* Submit button */}
          <TouchableOpacity style={[styles.submitBtn, submitted && styles.btnDisabled]} onPress={handleSubmit} disabled={submitting || submitted}>
            {submitting
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.submitBtnText}>
                  {connectivity.mode === 'sms' ? '📱 ' : connectivity.mode === 'offline' ? '💾 ' : '☁️ '}
                  {t('signSubmit')}
                </Text>
            }
          </TouchableOpacity>

          {/* SMS segments output */}
          {smsSegments.length > 0 && (
            <View style={styles.smsBox}>
              <Text style={styles.smsTitle}>📱 SMS Segments ({smsSegments.length}) [SIMULATED]</Text>
              {smsSegments.map((seg, i) => (
                <View key={i} style={styles.smsSeg}>
                  <Text style={styles.smsSegText} selectable>{seg}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Result */}
          {submitResult && (
            <View style={[styles.resultBox, submitResult.includes('❌') && styles.resultError]}>
              <Text style={styles.resultText}>{submitResult}</Text>
            </View>
          )}

          {photoProblem && (
            <TouchableOpacity style={styles.nextBtn} onPress={() => { resetPhoto(); setSubmitResult(null); setStep(1); }}>
              <Text style={styles.nextBtnText}>↺ {t('chooseAnother')}</Text>
            </TouchableOpacity>
          )}
          {!submitted && !photoProblem && (
            <TouchableOpacity style={styles.backBtn} onPress={() => setStep(3)}>
              <Text style={styles.backBtnText}>← Edit</Text>
            </TouchableOpacity>
          )}
        </>
      )}

      {/* ── Photo source picker sheet (Camera / Gallery) ── */}
      <Modal
        visible={showPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPicker(false)}
      >
        <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setShowPicker(false)}>
          <View style={styles.sheetCard}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Add Herb Photo</Text>
            <Text style={styles.sheetSubtitle}>GPS + timestamp lock at the moment of capture</Text>

            <TouchableOpacity style={styles.sheetOption} onPress={handleCamera}>
              <View style={[styles.optionIcon, { backgroundColor: '#e8f5e9' }]}>
                <Text style={styles.optionIconText}>📷</Text>
              </View>
              <View style={styles.optionTexts}>
                <Text style={styles.optionTitle}>Click Photo</Text>
                <Text style={styles.optionSub}>Opens camera — recommended for freshness proof</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.sheetOption} onPress={handleGallery}>
              <View style={[styles.optionIcon, { backgroundColor: '#fff8e1' }]}>
                <Text style={styles.optionIconText}>🖼️</Text>
              </View>
              <View style={styles.optionTexts}>
                <Text style={styles.optionTitle}>Upload from Gallery</Text>
                <Text style={styles.optionSub}>Choose an existing photo from your device</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.sheetCancel} onPress={() => setShowPicker(false)}>
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container:          { flex: 1, backgroundColor: '#f5f5f0' },
  content:            { padding: 16, paddingBottom: 48 },
  error:              { color: '#c0392b', fontSize: 12, marginTop: 4 },
  warning:            { color: '#e67e22', fontSize: 12, marginTop: 4, fontWeight: '600' },
  label:              { fontSize: 13, fontWeight: '600', color: '#333', marginTop: 14, marginBottom: 4 },
  input:              { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, fontSize: 14, color: '#222', backgroundColor: '#fff' },
  row:                { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  chip:               { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: '#ccc', marginRight: 8, backgroundColor: '#fff', marginBottom: 4 },
  chipActive:         { backgroundColor: G, borderColor: G },
  chipText:           { fontSize: 12, color: '#555' },
  chipTextActive:     { color: '#fff', fontWeight: '600' },
  btnRow:             { flexDirection: 'row', gap: 8, marginTop: 16 },
  nextBtn:            { backgroundColor: G, borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 16 },
  nextBtnText:        { color: '#fff', fontSize: 14, fontWeight: '700' },
  backBtn:            { backgroundColor: '#eee', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 16, minWidth: 80 },
  backBtnText:        { color: '#555', fontSize: 14, fontWeight: '600' },
  btnDisabled:        { opacity: 0.4 },

  // Camera
  cameraBox:          { borderRadius: 16, overflow: 'hidden', marginBottom: 12, minHeight: 180 },
  cameraBtn:          { backgroundColor: '#222', borderRadius: 16, padding: 32, alignItems: 'center', minHeight: 180, justifyContent: 'center' },
  cameraBtnIcon:      { fontSize: 48 },
  cameraBtnText:      { color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 8 },
  cameraBtnSub:       { color: '#aaa', fontSize: 11, marginTop: 4 },
  cameraSuccess:      { backgroundColor: '#d4edda', borderRadius: 16, padding: 16, alignItems: 'center' },
  cameraRejected:     { backgroundColor: '#fde8e8', borderWidth: 2, borderColor: '#c0392b' },
  photoSourceText:    { fontSize: 12, color: '#555', marginTop: 2 },
  verdictRow:         { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  verdictText:        { fontSize: 14, color: '#333', fontWeight: '600' },
  verdictBox:         { alignItems: 'center', marginTop: 8 },
  verdictBad:         { fontSize: 17, fontWeight: '800', color: '#c0392b', textAlign: 'center' },
  verdictDetail:      { fontSize: 13, color: '#444', marginTop: 4, textAlign: 'center' },
  cameraSuccessText:  { fontSize: 14, fontWeight: '700', color: G, marginTop: 6 },
  cameraNote:         { fontSize: 11, color: '#888', marginTop: 6, textAlign: 'center' },
  photoPreview:       { width: '100%', height: 180, borderRadius: 12, marginBottom: 8 },
  retakeLink:         { color: G, fontSize: 13, fontWeight: '600', marginTop: 6, padding: 4 },

  // Photo picker bottom sheet
  sheetOverlay:       { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheetCard:          { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 36 },
  sheetHandle:        { width: 40, height: 4, backgroundColor: '#ddd', borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  sheetTitle:         { fontSize: 18, fontWeight: '800', color: '#111', marginBottom: 4 },
  sheetSubtitle:      { fontSize: 12, color: '#888', marginBottom: 20 },
  sheetOption:        { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderColor: '#f5f5f5' },
  optionIcon:         { width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
  optionIconText:     { fontSize: 26 },
  optionTexts:        { flex: 1 },
  optionTitle:        { fontSize: 16, fontWeight: '700', color: '#111', marginBottom: 2 },
  optionSub:          { fontSize: 12, color: '#888' },
  sheetCancel:        { marginTop: 16, alignItems: 'center', paddingVertical: 12 },
  sheetCancelText:    { fontSize: 15, color: '#888', fontWeight: '600' },

  // Info card
  infoCard:           { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginTop: 12, borderLeftWidth: 4, borderLeftColor: G },
  infoTitle:          { fontSize: 13, fontWeight: '700', color: G, marginBottom: 6 },
  infoRow:            { fontSize: 12, color: '#444', marginVertical: 2 },
  infoSub:            { fontSize: 10, color: '#aaa', marginTop: 4, fontStyle: 'italic' },

  // AI
  aiCard:             { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 10, elevation: 1 },
  aiCardTitle:        { fontSize: 13, fontWeight: '700', color: '#333', marginBottom: 8 },
  aiRow:              { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  aiLabel:            { fontSize: 12, color: '#666' },
  aiValue:            { fontSize: 12, fontWeight: '600', color: '#222' },
  aiNote:             { fontSize: 10, color: '#aaa', marginTop: 4, fontStyle: 'italic' },
  barBg:              { height: 8, backgroundColor: '#eee', borderRadius: 4, marginTop: 6, overflow: 'hidden' },
  barFill:            { height: 8, borderRadius: 4 },

  // Eco checklist
  sectionHeader:      { fontSize: 15, fontWeight: '700', color: '#333', marginTop: 20, marginBottom: 8 },
  ecoItem:            { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 10, padding: 12, marginBottom: 8, elevation: 1, alignItems: 'flex-start' },
  ecoIcon:            { fontSize: 20, marginRight: 10, marginTop: 2 },
  ecoLabel:           { fontSize: 13, fontWeight: '600', color: '#333', marginBottom: 4 },
  ecoOptions:         { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ecoOpt:             { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: '#ddd', backgroundColor: '#f9f9f9' },
  ecoOptGood:         { backgroundColor: '#d4edda', borderColor: '#27ae60' },
  ecoOptBad:          { backgroundColor: '#fde8e8', borderColor: '#e74c3c' },
  ecoOptText:         { fontSize: 11, color: '#555' },
  ecoOptTextActive:   { fontWeight: '700', color: '#222' },
  ecoPoints:          { fontSize: 14, fontWeight: '900', marginLeft: 8, marginTop: 4 },
  ecoPointsGood:      { color: G },
  ecoPointsBad:       { color: '#ccc' },

  // Incentive calculator
  incentiveCard:      { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginVertical: 12, elevation: 2, borderLeftWidth: 4, borderLeftColor: '#f39c12' },
  incentiveTitle:     { fontSize: 14, fontWeight: '700', color: '#333', marginBottom: 10 },
  incentiveRow:       { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  incentiveLabel:     { fontSize: 13, color: '#666' },
  incentiveValue:     { fontSize: 14, fontWeight: '700', color: '#222' },
  incentiveTotalRow:  { borderTopWidth: 1, borderColor: '#eee', marginTop: 6, paddingTop: 8 },
  incentiveTotalLabel:{ fontSize: 14, fontWeight: '700', color: '#333' },
  incentiveTotalValue:{ fontSize: 20, fontWeight: '900', color: G },
  incentiveSynth:     { fontSize: 10, color: '#aaa', marginTop: 6, fontStyle: 'italic' },

  // Step 4
  connBadge:          { borderRadius: 8, padding: 10, alignItems: 'center', marginBottom: 12 },
  connText:           { color: '#fff', fontSize: 13, fontWeight: '700' },
  receiptCard:        { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 12, elevation: 1 },
  receiptTitle:       { fontSize: 14, fontWeight: '700', color: '#333', marginBottom: 8 },
  receiptRow:         { fontSize: 12, color: '#555', marginVertical: 2 },
  receiptMono:        { fontFamily: 'monospace', fontSize: 11, color: G },
  qrBox:              { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 12, alignItems: 'center', elevation: 1 },
  qrTitle:            { fontSize: 14, fontWeight: '700', color: '#333', marginBottom: 8 },
  qrSimulated:        { alignItems: 'center', padding: 12, backgroundColor: '#f9f9f9', borderRadius: 8, borderWidth: 1, borderColor: '#ddd' },
  qrEmoji:            { fontFamily: 'monospace', fontSize: 10, color: '#333', textAlign: 'center', lineHeight: 14 },
  qrBatchId:          { fontFamily: 'monospace', fontSize: 11, color: G, marginTop: 6 },
  qrNote:             { fontSize: 10, color: '#aaa', textAlign: 'center', marginTop: 6, fontStyle: 'italic' },
  submitBtn:          { backgroundColor: G, borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 12 },
  submitBtnText:      { color: '#fff', fontSize: 15, fontWeight: '700' },
  smsBox:             { backgroundColor: '#fff', borderRadius: 8, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#ddd' },
  smsTitle:           { fontWeight: '700', color: '#333', marginBottom: 6, fontSize: 13 },
  smsSeg:             { backgroundColor: '#f0f0f0', borderRadius: 6, padding: 8, marginTop: 6 },
  smsSegText:         { fontFamily: 'monospace', fontSize: 9, color: '#333' },
  resultBox:          { backgroundColor: '#d4edda', borderRadius: 8, padding: 14, marginBottom: 12, alignItems: 'center' },
  resultError:        { backgroundColor: '#fde8e8' },
  resultText:         { fontSize: 13, color: '#155724', textAlign: 'center', fontWeight: '600' },
});
