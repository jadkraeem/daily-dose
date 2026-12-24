@echo off
rem Daily Dose: يضيف الطباعة المباشرة (بلا نافذة) لتطبيقات Daily Dose المثبتة على هالجهاز
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command "$f='%~f0'; iex ((Get-Content -LiteralPath $f -Encoding UTF8 | Select-Object -Skip 7) -join [char]10)"
echo.
pause
exit /b
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$shell = New-Object -ComObject Shell.Application   # بيدعم أسماء الاختصارات العربية
$dirs = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory'),
  [Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('CommonPrograms'),
  (Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'))
Write-Host ''
Write-Host '  Daily Dose — الطباعة المباشرة بدون نافذة'
Write-Host '  ----------------------------------------'
$n = 0
foreach ($d in $dirs) {
  if (-not $d -or -not (Test-Path -LiteralPath $d)) { continue }
  Get-ChildItem -LiteralPath $d -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | Where-Object { $_.BaseName -match 'Daily Dose' } | ForEach-Object {
    $l = $shell.Namespace($_.DirectoryName).ParseName($_.Name).GetLink
    # الكاشير والمطبخ بس (منيو الزبون ما إلو دخل)
    if ($l.Arguments -match '--app-id' -and ($_.BaseName -match 'الكاشير|المطبخ|Cashier|Kitchen' -or $l.Arguments -match 'casher|kitchen')) {
      if ($l.Arguments -notmatch '--kiosk-printing') { $l.Arguments = ($l.Arguments.Trim() + ' --kiosk-printing'); $l.Save() }
      Write-Host ('  ✓ ' + $_.BaseName)
      $n++
    }
  }
}
Write-Host ''
if ($n -eq 0) {
  Write-Host '  ما لقينا تطبيق Daily Dose مثبّت على هالجهاز.'
  Write-Host '  ثبّت تطبيق الكاشير من زر «ثبّت» بالكاشير، وبعدين شغّل هالملف مرة تانية.'
} else {
  Write-Host '  تمام! الخطوة الأخيرة:'
  Write-Host '  1) سكّر كل نوافذ Chrome و Edge (حتى الأيقونة الصغيرة جنب الساعة إذا موجودة).'
  Write-Host '  2) خلّي طابعة الفواتير هي الطابعة الافتراضية بويندوز.'
  Write-Host '  3) افتح الكاشير من أيقونته: الفواتير بتنطبع لحالها بدون نافذة.'
}
