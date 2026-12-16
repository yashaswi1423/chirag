# ✅ Fix "Cannot connect to Metro" Error

## Root Cause
Your phone **cannot reach** Metro bundler at `192.168.1.111:8081` because:
1. Windows Firewall is blocking incoming connections on port 8081
2. Phone and PC might be on different Wi-Fi networks

---

## ✅ Solution 1: Open Windows Firewall (EASIEST)

### Step 1: Open Windows Defender Firewall
1. Press `Windows + R`
2. Type `firewall.cpl`
3. Press Enter

### Step 2: Allow an app through firewall
1. Click **"Allow an app or feature through Windows Defender Firewall"**
2. Click **"Change settings"** (top right)
3. Click **"Allow another app..."**
4. Click **"Browse..."**
5. Navigate to: `C:\Program Files\nodejs\node.exe`
6. Select `node.exe` → Click **"Add"**
7. Make sure **both** "Private" and "Public" checkboxes are checked
8. Click **"OK"**

### Step 3: Restart Expo
On your PC, press `Ctrl+C` in the terminal to stop Metro, then run:
```bash
cd C:\Users\ADMIN\OneDrive\Desktop\chirag\apps\mobile
npx expo start --clear
```

### Step 4: Scan QR again
Open the HTML page or scan the QR code from the terminal.

---

## ✅ Solution 2: Temporarily Disable Firewall (TESTING ONLY)

**⚠️ NOT recommended for production, only for quick testing:**

1. Press `Windows + R`
2. Type `firewall.cpl`
3. Click **"Turn Windows Defender Firewall on or off"**
4. Select **"Turn off Windows Defender Firewall"** for Private network
5. Click **"OK"**
6. Scan QR code again on phone

**After testing, TURN FIREWALL BACK ON!**

---

## ✅ Verify Connection (On Phone)

### Test 1: Check if phone is on same Wi-Fi
1. On your **PC**, open CMD and type: `ipconfig`
2. Find your Wi-Fi adapter IP: `192.168.1.111`
3. On your **phone**, go to Settings → Wi-Fi
4. Check the connected network name and IP range (should be `192.168.1.x`)
5. If different network → connect to same Wi-Fi as PC

### Test 2: Ping test from phone
1. Download **"Ping & DNS"** app from Play Store (or any network tool)
2. Ping `192.168.1.111`
3. If timeout → phone can't reach PC (firewall or network issue)
4. If successful → phone can reach PC, issue is with Metro

---

## ✅ Alternative: Use USB Debugging (No Wi-Fi needed)

If Wi-Fi/firewall is too complicated, use USB:

1. Enable **USB Debugging** on phone (Settings → Developer Options)
2. Connect phone to PC via USB cable
3. On PC, run:
   ```bash
   adb reverse tcp:8081 tcp:8081
   adb reverse tcp:3001 tcp:3001
   adb reverse tcp:8000 tcp:8000
   ```
4. In Expo Go, manually enter URL: `exp://localhost:8081`

---

## 📱 Current Status

**Metro Bundler:** ✅ Running on `exp://192.168.1.111:8081`  
**PC IP:** `192.168.1.111`  
**Port:** `8081` (LISTENING on all interfaces)  
**Firewall:** ❌ **BLOCKED** (needs exception for node.exe)  
**Phone SDK:** Expo Go SDK 51 (make sure you have the right version)

---

## 🔧 Quick Commands Reference

### Check if Metro is running:
```bash
netstat -an | findstr "8081"
```
Should show: `0.0.0.0:8081   LISTENING`

### Get PC IP:
```bash
ipconfig | findstr "IPv4"
```

### Stop/Restart Metro:
```bash
# Stop: Ctrl+C in terminal
# Start:
cd C:\Users\ADMIN\OneDrive\Desktop\chirag\apps\mobile
set REACT_NATIVE_PACKAGER_HOSTNAME=192.168.1.111
npx expo start --clear
```

---

## ✅ Expected Result After Fix

- Phone scans QR → Expo Go connects to Metro
- Yellow banner appears: "Downloading JavaScript bundle"
- App loads with orange banner: "📱 EXPO GO — Memory-only storage"
- Login screen appears

---

**Next steps after firewall is opened:**
1. Scan QR code again
2. If still fails, check phone is on `192.168.1.x` network
3. If still fails, use USB debugging method
