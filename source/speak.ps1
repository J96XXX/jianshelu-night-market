$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$lines=Get-Content -Encoding UTF8 -Raw lines.json | ConvertFrom-Json
$folder=New-Item -ItemType Directory -Path ../speech -Force
foreach($voice in @('Kangkang','Yaoyao')){
 $sp=New-Object System.Speech.Synthesis.SpeechSynthesizer
 $sp.SelectVoice("Microsoft $voice")
 foreach($group in $lines.PSObject.Properties){
  $i=0
  foreach($line in $group.Value){
   $sp.Rate=if($group.Name -in @('ouch','fight','reply')){3}else{1}
   $file=Join-Path $folder.FullName "$voice-$($group.Name)-$i.wav"
   $sp.SetOutputToWaveFile($file)
   $sp.Speak($line)
   $sp.SetOutputToNull()
   $i++
  }
 }
 $sp.Dispose()
}
