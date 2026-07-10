/* storage.js
   Wrapper utilities for Local Storage with namespaced keys.
   Contains helpers for theme, favorites, learned, quiz stats, daily/streak,
   recent activity, and user-added vocabulary management (get/add/delete).
*/

const Storage = (function(){
  const PREFIX = 'llapp_v1_';

  function _key(name){ 
    return PREFIX + name; 
  }

  function getJSON(name, fallback){
    try{
      const v = localStorage.getItem(_key(name));
      return v ? JSON.parse(v) : fallback;
    }catch(e){
      console.error('Storage getJSON error', e);
      return fallback;
    }
  }

function setJSON(name, value){
  try{
    const serialized = JSON.stringify(value);
    localStorage.setItem(_key(name), serialized);
    return { success: true };
  }catch(e){
    // ✅ Handle quota exceeded specifically
    if(e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED'){
      console.error('LocalStorage quota exceeded. Attempting cleanup...');
      try{
        // Try to free up space by clearing old activity log
        localStorage.removeItem(_key('recent'));
        localStorage.setItem(_key(name), JSON.stringify(value));
        return { success: true, recovered: true, message: 'Recovered by clearing activity log' };
      }catch(e2){
        return { success: false, error: 'QuotaExceeded', message: 'Storage full - unable to save' };
      }
    }
    console.error('Storage setJSON error', e);
    return { success: false, error: e.name, message: e.message };
  }
}

function setString(name, value){
  try{
    localStorage.setItem(_key(name), value);
    return { success: true };
  }catch(e){
    if(e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED'){
      console.error('LocalStorage quota exceeded');
      return { success: false, error: 'QuotaExceeded', message: 'Storage full' };
    }
    return { success: false, error: e.name, message: e.message };
  }
}

  function getString(name, fallback=''){
    const v = localStorage.getItem(_key(name));
    return v !== null ? v : fallback;
  }

  function setString(name, value){
    localStorage.setItem(_key(name), value);
  }

  // Return public API
  return {
    // Theme management
    getTheme(){ 
      return getString('theme', 'light'); 
    },
    setTheme(t){ 
      setString('theme', t); 
    },

    // Favorites management
    getFavorites(lang){ 
      return getJSON(`favorites_${lang}`, []); 
    },
    toggleFavorite(lang, id){
      const arr = new Set(this.getFavorites(lang));
      if(arr.has(id)) arr.delete(id); 
      else arr.add(id);
      setJSON(`favorites_${lang}`, Array.from(arr));
    },
    removeFavorite(lang, id){
      const arr = new Set(this.getFavorites(lang));
      arr.delete(id);
      setJSON(`favorites_${lang}`, Array.from(arr));
    },

    // Learned management
    getLearned(lang){ 
      return getJSON(`learned_${lang}`, []); 
    },
    toggleLearned(lang, id){
      const arr = new Set(this.getLearned(lang));
      if(arr.has(id)) arr.delete(id); 
      else arr.add(id);
      setJSON(`learned_${lang}`, Array.from(arr));
    },
    removeLearned(lang, id){
      const arr = new Set(this.getLearned(lang));
      arr.delete(id);
      setJSON(`learned_${lang}`, Array.from(arr));
    },

    // Quiz statistics
    getQuizStats(){ 
      return getJSON('quiz_stats', {total:0, correct:0, attempts:0}); 
    },
    addQuizResult(correct){
      const stats = this.getQuizStats();
      stats.total = (stats.total||0) + 1;
      stats.correct = (stats.correct||0) + (correct?1:0);
      stats.attempts = (stats.attempts||0) + 1;
      setJSON('quiz_stats', stats);
    },
    setQuizStats(s){ 
      setJSON('quiz_stats', s); 
    },

    // Daily goal tracking
    getDaily(){ 
      return getJSON('daily', {goal:10, learnedToday:0, lastDate:null}); 
    },
    updateDaily(increment=1){
      const today = (new Date()).toISOString().slice(0,10);
      const d = this.getDaily();
      if(d.lastDate !== today){
        d.lastDate = today;
        d.learnedToday = increment;
      }else{
        d.learnedToday = (d.learnedToday||0) + increment;
      }
      setJSON('daily', d);
    },
    setDailyGoal(n){ 
      const d = this.getDaily(); 
      d.goal = n; 
      setJSON('daily', d); 
    },

    // Streak tracking
    getStreak(){ 
      return getJSON('streak', {current:0, lastDate:null}); 
    },
    updateStreak(){
      const today = (new Date()).toISOString().slice(0,10);
      const s = this.getStreak();
      if(s.lastDate === today) return s;
      
      const yesterday = new Date(); 
      yesterday.setDate(yesterday.getDate()-1);
      const ystr = yesterday.toISOString().slice(0,10);
      
      if(s.lastDate === ystr){
        s.current = (s.current||0) + 1;
      }else{
        s.current = 1;
      }
      s.lastDate = today;
      setJSON('streak', s);
      return s;
    },

    // Recent activity tracking
    recentActivity(){ 
      return getJSON('recent', []); 
    },
    addActivity(entry){
      const a = this.recentActivity();
      a.unshift({time: new Date().toISOString(), ...entry});
      while(a.length > 30) a.pop();
      setJSON('recent', a);
    },

    // User-added vocabulary management
    getUserVocab(lang){
      return getJSON(`user_vocab_${lang}`, []);
    },
getUserVocab(lang){
  return getJSON(`user_vocab_${lang}`, []);
},
addUserVocab(lang, item){
  const key = `user_vocab_${lang}`;
  const arr = getJSON(key, []);

  if(lang === 'english'){
    arr.push({
      word: item.word,
      ipa: item.ipa || '',
      meaning: item.meaning || '',
      translation: item.translation || ''
    });
  } else if (lang === 'russian') {
    // Normalization: accept many incoming shapes (ipa, phonetic, pronunciation, phonetics array)
    let ipaVal = '';
    if(item.ipa && typeof item.ipa === 'string' && item.ipa.trim()) ipaVal = item.ipa.trim();
    else if(item.phonetic && typeof item.phonetic === 'string' && item.phonetic.trim()) ipaVal = item.phonetic.trim();
    else if(item.pronunciation && typeof item.pronunciation === 'string' && item.pronunciation.trim()) ipaVal = item.pronunciation.trim();
    else if(item.transcription && typeof item.transcription === 'string' && item.transcription.trim()) ipaVal = item.transcription.trim();
    else if(Array.isArray(item.phonetics) && item.phonetics.length){
      // some APIs return phonetics: [{ text: "...", audio: "..." }, ...]
      for(const ph of item.phonetics){
        if(!ph) continue;
        if(typeof ph === 'string' && ph.trim()){ ipaVal = ph.trim(); break; }
        if(ph.text && typeof ph.text === 'string' && ph.text.trim()){ ipaVal = ph.text.trim(); break; }
      }
    }

    arr.push({
      word: item.word,
      ipa: ipaVal || '',
      meaning: item.meaning || '',
      translation: item.translation || ''
    });
  } else {
    // chinese
    arr.push({
      hanzi: item.hanzi,
      pinyin: item.pinyin || '',
      meaning: item.meaning || ''
    });
  }

  const saveResult = setJSON(key, arr);
  return saveResult;
},
deleteUserVocab(lang, stableKey){
  const key = `user_vocab_${lang}`;
  const arr = getJSON(key, []);
  
  const idx = arr.findIndex(item => {
    let itemKey = '';
    if(lang === 'english' || lang === 'russian') itemKey = item.word;
    else itemKey = item.hanzi;
    return itemKey === stableKey;
  });
  
  if(idx !== -1){
    arr.splice(idx, 1);
    setJSON(key, arr);
    return true;
  }
  return false;
},

updateUserVocab(lang, stableKey, updates){
  const key = `user_vocab_${lang}`;
  const arr = getJSON(key, []);
  const idx = arr.findIndex(item => {
    if(lang === 'english' || lang === 'russian') return (item.word || '') === stableKey;
    return (item.hanzi || '') === stableKey;
  });
  if(idx === -1) return { success: false, message: 'not found' };
  arr[idx] = Object.assign({}, arr[idx], updates || {});
  const saveResult = setJSON(key, arr);
  return saveResult;
},

    // Clear all storage (debugging)
    clearAll(){ 
      const keys = Object.keys(localStorage).filter(k => k.startsWith(PREFIX));
      keys.forEach(k => localStorage.removeItem(k));
    }
  };
})();
