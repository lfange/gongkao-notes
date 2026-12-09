param([string]$Url, [string]$Find = '')
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
$wc = New-Object System.Net.WebClient
$wc.Headers.Add('User-Agent', $ua)
$bytes = $wc.DownloadData($Url)
$html = [Text.Encoding]::UTF8.GetString($bytes)
$text = $html -replace '(?s)<script.*?</script>', '' -replace '(?s)<style.*?</style>', '' -replace '<[^>]+>', "`n" -replace '&nbsp;', ' ' -replace '&amp;', '&'
$lines = $text -split "`n" | ForEach-Object { $_.Trim() } | Where-Object { $_.Length -gt 15 }
[Console]::OutputEncoding = [Text.Encoding]::UTF8
if ($Find -ne '') {
  $idx = 0
  foreach ($l in $lines) {
    if ($l -match $Find) {
      $start = [Math]::Max(0, $idx - 1); $end = [Math]::Min($lines.Count - 1, $idx + 20)
      for ($j = $start; $j -le $end; $j++) { Write-Output $lines[$j] }
      Write-Output '===================='
    }
    $idx++
  }
} else {
  $all = ($lines -join "`n")
  Write-Output $all.Substring(0, [Math]::Min(13000, $all.Length))
}
