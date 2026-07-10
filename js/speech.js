/* speech.js
   Simple SpeechSynthesis utilities for English (en-US) and Chinese (zh-CN).
   Exposes speak(text, lang) and stopSpeaking()
*/

const Speech = (function(){
  const synth = window.speechSynthesis;

  function getVoiceForLang(lang){
  const voices = synth.getVoices();
  if(!voices || voices.length===0) return null;
  
  // 1. Try exact match (e.g., "en-US" or "zh-CN")
  let v = voices.find(v => v.lang === lang);
  if(v) return v;
  
  // 2. Try language code prefix (e.g., "en" for "en-US")
  const langPrefix = lang.split('-')[0];
  v = voices.find(v => v.lang && v.lang.startsWith(langPrefix));
  if(v) return v;
  
  // 3. Try language-specific defaults as fallback
  if(langPrefix === 'en') {
    // Prefer English default
    v = voices.find(v => v.lang && (v.lang.includes('en-US') || v.lang.includes('en-GB') || v.lang.startsWith('en')));
    if(v) return v;
  } else if(langPrefix === 'zh') {
    // Prefer Mandarin Chinese
    v = voices.find(v => v.lang && (v.lang.includes('zh-CN') || v.lang.includes('zh')));
    if(v) return v;
  }
  
  // 4. Last resort: first available voice
  return voices.length > 0 ? voices[0] : null;
}

  function speak(text, lang='en-US', rate=0.95, pitch=1){
    if(!('speechSynthesis' in window)) {
      console.warn('No SpeechSynthesis available');
      return;
    }
    
    const attempt = () => {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = rate;
      utter.pitch = pitch;
      const voice = getVoiceForLang(lang);
      if(voice) utter.voice = voice;
      synth.cancel();
      synth.speak(utter);
    };
    
    // Try immediately if voices are ready
    if(synth.getVoices().length > 0){
      attempt();
      return;
    }
    
    // ✅ Implement robust voice loading with timeout
    let voiceCheckCount = 0;
    const voiceCheckInterval = setInterval(() => {
      if(synth.getVoices().length > 0){
        clearInterval(voiceCheckInterval);
        attempt();
        return;
      }
      voiceCheckCount++;
      if(voiceCheckCount > 50){ // 5 second timeout (50 * 100ms)
        clearInterval(voiceCheckInterval);
        console.warn('Voice list failed to load; using system default');
        attempt(); // Try anyway with system default
      }
    }, 100);
    
    // Also set onvoiceschanged as backup
    synth.onvoiceschanged = () => {
      clearInterval(voiceCheckInterval);
      attempt();
    };
  }

  function stop(){
    if(synth) synth.cancel();
  }

  return { speak, stop };
})();