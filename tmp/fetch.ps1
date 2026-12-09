param([string]$Url, [int]$Max = 14000)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
$wc = New-Object System.Net.WebClient
$wc.Headers.Add('User-Agent', $ua)
$bytes = $wc.DownloadData($Url)
$html = [Text.Encoding]::UTF8.GetString($bytes)
$m = [regex]::Match($html, '(?s)<div[^>]*(pages_content|article|TRS_Editor|content)[^>]*>(.*?)</div>\s*(?:<div|<script)')
$body = if ($m.Success) { $m.Groups[2].Value } else { $html }
$text = $body -replace '(?s)<script.*?</script>', '' -replace '(?s)<style.*?</style>', '' -replace '<[^>]+>', "`n" -replace '&nbsp;', ' ' -replace '&amp;', '&'
$text = ($text -split "`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ }) -join "`n"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Write-Output $text.Substring(0, [Math]::Min($Max, $text.Length))
