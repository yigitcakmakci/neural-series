param($dir)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]
function Await($op,$type){$t=$asTask.MakeGenericMethod($type).Invoke($null,@($op));$t.Wait();$t.Result}
$inv=[Globalization.CultureInfo]::InvariantCulture
$s=New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$s.Voice=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices|?{$_.DisplayName -eq 'Microsoft Tolga'}
New-Item -ItemType Directory -Force "$dir\wav2"|Out-Null
foreach($l in [IO.File]::ReadAllLines("$dir\lines2.txt",[Text.Encoding]::UTF8)){
  $r,$p,$id,$t=$l.Split('|',4);$s.Options.SpeakingRate=[double]::Parse($r,$inv);$s.Options.AudioPitch=[double]::Parse($p,$inv)
  $q=Await ($s.SynthesizeTextToStreamAsync($t)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $rd=New-Object Windows.Storage.Streams.DataReader($q.GetInputStreamAt(0));[void](Await ($rd.LoadAsync([uint32]$q.Size)) ([uint32]))
  $b=New-Object byte[] $q.Size;$rd.ReadBytes($b);[IO.File]::WriteAllBytes("$dir\wav2\$id.wav",$b)}
$m=(Get-ChildItem "$dir\wav2\T*.wav"|Measure-Object Length -Sum).Sum/32000/60
"{0} files, {1:0.0} minutes of ordinary speech" -f (Get-ChildItem "$dir\wav2").Count,$m
