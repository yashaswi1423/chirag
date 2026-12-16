# Run this as ADMINISTRATOR to open firewall for Metro Bundler
# Right-click → "Run with PowerShell" → Allow when prompted

Write-Host "Opening Windows Firewall for Metro Bundler (port 8081)..." -ForegroundColor Yellow

# Allow Node.js through firewall
$nodePath = "C:\Program Files\nodejs\node.exe"

# Add inbound rule for port 8081
netsh advfirewall firewall add rule `
  name="Metro Bundler 8081 IN" `
  dir=in `
  action=allow `
  protocol=TCP `
  localport=8081 `
  profile=any

# Add outbound rule for port 8081  
netsh advfirewall firewall add rule `
  name="Metro Bundler 8081 OUT" `
  dir=out `
  action=allow `
  protocol=TCP `
  localport=8081 `
  profile=any

# Allow Node.exe itself
if (Test-Path $nodePath) {
    netsh advfirewall firewall add rule `
      name="Node.js Metro" `
      dir=in `
      action=allow `
      program=$nodePath `
      profile=any
    Write-Host "✅ Node.exe allowed through firewall" -ForegroundColor Green
}

Write-Host ""
Write-Host "✅ Firewall rules added!" -ForegroundColor Green
Write-Host ""
Write-Host "Now go to your terminal and restart Expo:" -ForegroundColor Cyan
Write-Host "  cd C:\Users\ADMIN\OneDrive\Desktop\chirag\apps\mobile" -ForegroundColor White
Write-Host "  npx expo start --clear" -ForegroundColor White
Write-Host ""
Write-Host "Metro URL: exp://192.168.1.111:8081" -ForegroundColor Yellow
Write-Host ""
Read-Host "Press Enter to exit"
