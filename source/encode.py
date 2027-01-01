from pathlib import Path
import base64,json,subprocess,imageio_ffmpeg
from concurrent.futures import ThreadPoolExecutor
def encode(src):
    data=subprocess.check_output([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-i',str(src),'-af','silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.06,areverse,volume=2dB','-ar','24000','-ac','1','-f','mp3','-b:a','56k','pipe:1'])
    assert len(data)>1500,src
    return (src.stem,base64.b64encode(data).decode())
with ThreadPoolExecutor(5) as pool:
    sounds=dict(pool.map(encode,Path('../speech').glob('*.wav')))
Path('../voices.json').write_text(json.dumps(sounds),encoding='utf-8')
print(len(sounds),min(map(len,sounds.values())))
