/* js/app.js
   Main application: hash router, rendering pages, event wiring.
   Modifications:
   - Homepage layout changed to horizontal .home-panels on desktop (three equal-height panels).
   - Merge user-added vocabulary (from Storage) into ENGLISH_DATA / CHINESE_DATA at load.
   - Added "Add Vocabulary" form/UI on English and Chinese pages that:
       * Saves to Local Storage via Storage.addUserVocab(lang, item)
       * Attempts to auto-generate phonetics via dictionaryapi.dev (English)
       * Attempts a lightweight pinyin mapping fetch for Chinese (best-effort)
   Note: All existing logic preserved; changes are additive and degrade gracefully.
*/

let ENGLISH_DATA = [];
let CHINESE_DATA = [];
let RUSSIAN_DATA = [];
const main = document.getElementById('main');
const themeToggle = document.getElementById('theme-toggle');
const themeIcon = document.getElementById('theme-icon');
const SCREEN_VIDEO_PATH = './videos/screen-video.mp4';

// Utility to create elements quickly
function el(tag, props={}, children=[]){
  const node = document.createElement(tag);
  Object.entries(props).forEach(([k,v])=>{
    if(k === 'class') node.className = v;
    else if(k === 'html') node.innerHTML = v;
    else if(k === 'onclick') node.addEventListener('click', v);
    else if(k === 'style') node.setAttribute('style', v);
    else if(k === 'placeholder') node.setAttribute('placeholder', v);
    else node[k]=v;
  });
  (Array.isArray(children)?children:[children]).forEach(c=>{
    if(!c) return;
    if(typeof c === 'string') node.appendChild(document.createTextNode(c));
    else node.appendChild(c);
  });
  return node;
}

/* Form feedback helpers */
function showFormError(formElement, message){
  const existing = formElement.querySelector('.form-error');
  if(existing) existing.remove();
  
  const errorDiv = el('div', {
    class: 'form-error',
    style: 'color:#d32f2f;background:rgba(211,47,47,0.1);padding:8px 10px;border-radius:8px;margin-bottom:8px;font-size:13px;border-left:3px solid #d32f2f'
  }, message);
  
  formElement.insertBefore(errorDiv, formElement.firstChild);
  
  setTimeout(() => {
    if(existing) existing.remove();
  }, 4000);
}

function showFormSuccess(formElement, message){
  const existing = formElement.querySelector('.form-success');
  if(existing) existing.remove();
  
  const successDiv = el('div', {
    class: 'form-success',
    style: 'color:#2e7d32;background:rgba(46,125,50,0.1);padding:8px 10px;border-radius:8px;margin-bottom:8px;font-size:13px;border-left:3px solid #2e7d32'
  }, message);
  
  formElement.insertBefore(successDiv, formElement.firstChild);
  
  setTimeout(() => {
    if(successDiv) successDiv.remove();
  }, 3000);
}

/* Delete confirmation with custom styling (alternative to browser confirm) */
function showDeleteConfirmation(itemName, onConfirm) {
  const overlay = el('div', {
    style: 'position:fixed;inset:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:1000;backdrop-filter:blur(4px)'
  });
  
  const dialog = el('div', {
    style: 'background:var(--card-bg);border:1px solid var(--card-border);border-radius:16px;padding:20px;max-width:400px;box-shadow:var(--shadow-strong);backdrop-filter:blur(var(--glass-blur))'
  }, [
    el('div', { class: 'title' }, 'Delete vocabulary'),
    el('div', { class: 'subtitle', style: 'margin-top:8px;margin-bottom:16px' }, `Are you sure you want to delete "${itemName}"? This cannot be undone.`),
    el('div', { style: 'display:flex;gap:10px;justify-content:flex-end' }, [
      el('button', {
        class: 'control-btn',
        style: 'background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2)',
        onclick: () => overlay.remove()
      }, 'Cancel'),
      el('button', {
        class: 'control-btn delete-btn',
        style: 'background:rgba(211,47,47,0.15);border:1px solid rgba(211,47,47,0.3)',
        onclick: () => {
          overlay.remove();
          onConfirm();
        }
      }, 'Delete')
    ])
  ]);
  
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
}
/* ---------------------------
   Data loading: robust fetch for initial JSON (tries common paths)
   --------------------------- */
async function loadData(){
  // list of candidate paths to try, in order
  const candidates = [
    './data/russian.json', // common place if you keep other JSONs in /data
    './russian.json',      // repo root next to index.html
    '/data/russian.json',  // absolute path variant
    '/russian.json'
  ];

  // helper to fetch a single path and return parsed JSON or null
  async function tryFetchJson(path){
    try{
      const res = await fetch(path);
      if(!res.ok){
        console.warn(`russian.json not found at ${path} (status ${res.status})`);
        return null;
      }
      const json = await res.json();
      console.log(`Loaded russian.json from ${path} (items: ${Array.isArray(json) ? json.length : 'unknown'})`);
      return json;
    }catch(e){
      console.warn(`Error fetching ${path}:`, e);
      return null;
    }
  }

  // Load English and Chinese (these should be in ./data/ as before)
  try{
    const [eRes, cRes] = await Promise.all([
      fetch('./data/english.json'),
      fetch('./data/chinese.json')
    ]);
    if(!eRes.ok) throw new Error('Failed to load english.json: ' + eRes.status);
    if(!cRes.ok) throw new Error('Failed to load chinese.json: ' + cRes.status);
    ENGLISH_DATA = await eRes.json();
    CHINESE_DATA = await cRes.json();
    console.log('Loaded english/chinese counts:', ENGLISH_DATA.length, CHINESE_DATA.length);
  }catch(e){
    console.error('Error loading english/chinese data', e);
    ENGLISH_DATA = ENGLISH_DATA || [];
    CHINESE_DATA = CHINESE_DATA || [];
  }

  // Try candidate paths for russian.json until one succeeds
  RUSSIAN_DATA = [];
  for(const p of candidates){
    const j = await tryFetchJson(p);
    if(j && Array.isArray(j)){
      RUSSIAN_DATA = j;
      break;
    }
  }

  if(RUSSIAN_DATA.length === 0){
    console.warn('russian.json could not be loaded from any candidate path. Russian vocabulary will be empty until the file is placed in a served path.');
  }

  // Merge in user-added vocabulary (persisted in Storage)
  try{
    const userEn = Storage.getUserVocab('english') || [];
    if(userEn && userEn.length) ENGLISH_DATA = ENGLISH_DATA.concat(userEn);

    const userCn = Storage.getUserVocab('chinese') || [];
    if(userCn && userCn.length) CHINESE_DATA = CHINESE_DATA.concat(userCn);

    const userRu = Storage.getUserVocab('russian') || [];
    if(userRu && userRu.length) RUSSIAN_DATA = RUSSIAN_DATA.concat(userRu);

    console.log('After merging user vocab — counts: EN:', ENGLISH_DATA.length, 'CN:', CHINESE_DATA.length, 'RU:', RUSSIAN_DATA.length);
  }catch(e){
    console.error('Error merging user vocab', e);
  }
}

/* Helper: fetch English phonetics (dictionaryapi.dev) */
async function fetchEnglishPhonetics(word){
  try{
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
    if(!res.ok) return null;
    const data = await res.json();
    if(Array.isArray(data) && data.length){
      const entry = data[0];
      let ipa = entry.phonetic || '';
      let audio = '';
      if(entry.phonetics && entry.phonetics.length){
        const ph = entry.phonetics.find(p => p.text) || entry.phonetics[0];
        if(ph) ipa = ipa || ph.text || ipa;
        const audioItem = entry.phonetics.find(p => p.audio && p.audio.length>0);
        if(audioItem) audio = audioItem.audio;
      }
      return { ipa: ipa || '', audio: audio || '' };
    }
    return null;
  }catch(e){
    console.warn('English phonetics fetch failed', e);
    return null;
  }
}

/* Helper: lightweight Chinese pinyin attempt using a CDN-hosted mapping (best-effort) */
let _pinyinMapCache = null;
let _pinyinMapFailed = false;

// Robust fetch + numeric->diacritic conversion
async function fetchChinesePinyin(hanzi){
    try{
        if(typeof pinyinPro==="undefined"){
            console.error("pinyin-pro not loaded");
            return "";
        }

        return pinyinPro.pinyin(hanzi,{
            toneType:"symbol",
            type:"array"
        }).join(" ");

    }catch(e){
        console.error(e);
        return "";
    }
}

/* Normalize and save a Russian entry imported from web (best-effort)
   raw - the object returned from the remote API (unknown fields)
   options = { persist: true } (default true) - whether to call Storage.addUserVocab
   Returns the normalized item saved (including ipa if found), or null on failure
*/
async function normalizeAndSaveImportedRussian(raw = {}, options = { persist: true }) {
  if(!raw || typeof raw !== 'object') return null;

  // Build canonical item
  const item = {
    word: (raw.word || raw.text || raw.title || raw.term || '').toString().trim(),
    ipa: '',
    meaning: (raw.meaning || raw.definition || raw.gloss || raw.translation || '').toString().trim(),
    translation: (raw.translation || raw.meaning || raw.definition || '').toString().trim()
  };

  if(!item.word) return null; // nothing to do

  // Try common locations for pronunciation
  if(raw.ipa && typeof raw.ipa === 'string' && raw.ipa.trim()) item.ipa = raw.ipa.trim();
  else if(raw.phonetic && typeof raw.phonetic === 'string' && raw.phonetic.trim()) item.ipa = raw.phonetic.trim();
  else if(raw.pronunciation && typeof raw.pronunciation === 'string' && raw.pronunciation.trim()) item.ipa = raw.pronunciation.trim();
  else if(raw.transcription && typeof raw.transcription === 'string' && raw.transcription.trim()) item.ipa = raw.transcription.trim();
  else if(Array.isArray(raw.phonetics) && raw.phonetics.length){
    for(const ph of raw.phonetics){
      if(!ph) continue;
      if(typeof ph === 'string' && ph.trim()){ item.ipa = ph.trim(); break; }
      if(ph.text && typeof ph.text === 'string' && ph.text.trim()){ item.ipa = ph.text.trim(); break; }
    }
  } else if(raw.entries && Array.isArray(raw.entries)){
    for(const e of raw.entries){
      if(e.phonetic && typeof e.phonetic === 'string' && e.phonetic.trim()){ item.ipa = e.phonetic.trim(); break; }
      if(Array.isArray(e.phonetics) && e.phonetics.length){
        const ph = e.phonetics.find(p => p && (p.text || typeof p === 'string'));
        if(ph) item.ipa = (ph.text || ph).toString().trim();
      }
    }
  }

  // If we still have no ipa, attempt a best-effort Wiktionary lookup (async)
  if(!item.ipa && typeof fetchRussianPhonetics === 'function'){
    try{
      const ph = await fetchRussianPhonetics(item.word);
      if(ph && typeof ph === 'string') item.ipa = ph.trim();
    }catch(e){
      console.warn('normalizeAndSaveImportedRussian: Wiktionary fallback failed for', item.word, e);
    }
  }

  // Optionally persist (calls Storage.addUserVocab which we've updated to normalize)
  if(options && options.persist){
    try{
      Storage.addUserVocab('russian', item);
      // Keep in-memory data in sync so UI shows newly imported item right away
      try{ RUSSIAN_DATA.push(item); }catch(e){}
    }catch(e){
      console.error('normalizeAndSaveImportedRussian: failed to persist', e);
    }
  }

  return item;
}
/* ---------------------------
   Renderers and routing (modified renderHome and renderVocab)
   --------------------------- */
function updateNav(){
  document.querySelectorAll('.nav-btn').forEach(btn=>{
    btn.classList.toggle('active', btn.getAttribute('data-route') === location.hash || (location.hash==='' && btn.getAttribute('data-route')==='#/'));
  });
}

function formatProgress(){
  const total = (ENGLISH_DATA.length + CHINESE_DATA.length) || 1;
  const learned = (new Set(Storage.getLearned('english')).size) + (new Set(Storage.getLearned('chinese')).size);
  return Math.round((learned/total)*100);
}

/* Helper: clean up Russian IPA strings returned from sources
   - removes leading labels like "МФА:" or "IPA:"
   - removes trailing markers like "(файл)" or "(file)"
   - trims whitespace, collapses multiple spaces
*/
function cleanRussianIPA(raw) {
  if(!raw || typeof raw !== 'string') return raw;
  let s = raw.trim();

  // Remove leading labels in Cyrillic or Latin (common variants)
  // Matches: "МФА:", "МФА：", "IPA:", "IPA：", "ФОНЕТИКА:" etc.
  s = s.replace(/^\s*(?:МФА|ФОНЕТИКА|IPA|PHONETIC)\s*[:：]\s*/i, '');

  // Remove explicit "(файл)" or "(file)" markers (and common variants)
  s = s.replace(/\(\s*файл\s*\)/i, '');
  s = s.replace(/\(\s*file\s*\)/i, '');

  // If there's surrounding labels like "МФА: [ ... ] (файл)" above will remove the label and file tag.
  // Collapse repeated whitespace
  s = s.replace(/\s{2,}/g, ' ').trim();

  return s;
}

/* Helper: fetch Russian phonetics (best-effort via Wiktionary parse API),
   returning a cleaned IPA string (or null).
*/
async function fetchRussianPhonetics(word){
  if(!word) return null;
  try{
    const api = `https://ru.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(word)}&prop=text&format=json&origin=*`;
    const res = await fetch(api);
    if(!res.ok) {
      console.warn('Wiktionary fetch failed for', word, 'status', res.status);
      return null;
    }
    const js = await res.json();
    const html = js && js.parse && js.parse.text && js.parse.text['*'] ? js.parse.text['*'] : '';
    if(!html) return null;

    // parse returned HTML
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // 1) Search for elements likely containing IPA
    const sel = Array.from(doc.querySelectorAll('.IPA, .transcription, span.IPA, span.transcription'));
    const candidates = sel.map(el => (el.textContent||'').trim()).filter(Boolean);

    // 2) fallback: extract bracketed transcriptions like [ˈpoizd]
    const bracketMatches = [...html.matchAll(/\[([^\]]{1,50})\]/g)].map(m => m[1].trim());
    bracketMatches.forEach(m => { if(m) candidates.push(m); });

    // 3) dedupe and filter
    const uniq = Array.from(new Set(candidates)).filter(Boolean);

    // 4) Heuristic: choose the first string that contains IPA characters (like stress markers or common IPA letters)
    const ipaRegex = /[ˈˌɐɑæɒɔɛɜɪʊuʉəθðŋʃʒɡ]/u;
    let firstLikely = uniq.find(s => ipaRegex.test(s));

    // If none look like IPA, just pick first candidate
    if(!firstLikely && uniq.length) firstLikely = uniq[0];

    // Final cleanup
    if(firstLikely) {
      return cleanRussianIPA(firstLikely);
    }

    // If nothing found, last resort: try raw HTML bracket match
    const bracket = (html.match(/\[([^\]]{1,50})\]/) || [])[1];
    return bracket ? cleanRussianIPA(bracket) : null;

  }catch(e){
    console.warn('Russian phonetics fetch failed for', word, e);
    return null;
  }
}

function createPersistentMusicPlayer(){
  console.log('Creating persistent music player');
  
  const container = document.getElementById('persistent-music-container');
  if(!container){
    console.error('Persistent music container not found');
    return;
  }
  
  if(container.querySelector('.music-player-card')){
    console.log('Music player already exists');
    return;
  }
  
  const musicCard = el('div', {class:'card music-player-card'});
  let isExpanded = JSON.parse(localStorage.getItem('music_player_expanded')) !== false;
  
  musicCard.innerHTML = `
    <div class="music-player-header">
      <div class="music-header">
        <div class="music-title">Music</div>
        <div class="music-subtitle">OwO</div>
      </div>
      <button class="music-minimize-btn" id="music-minimize-btn" title="Minimize">−</button>
    </div>
    <div class="music-player-content" id="music-player-content">
      <div class="music-vinyl-container">
        <div class="music-vinyl" id="music-vinyl"></div>
      </div>
      <div class="music-controls">
        <button class="music-btn" id="music-shuffle-btn" title="Shuffle">🔀</button>
        <button class="music-btn" id="music-prev-btn" title="Previous">⏮</button>
        <button class="music-btn music-play-btn" id="music-play-btn" title="Play">▶</button>
        <button class="music-btn" id="music-next-btn" title="Next">⏭</button>
        <button class="music-btn" id="music-repeat-btn" title="Repeat">🔁</button>
      </div>
      <div class="music-progress-container">
        <input type="range" class="music-progress" id="music-progress" min="0" max="100" value="0">
        <div class="music-time" id="music-time">0:00 / 0:00</div>
      </div>
      <div class="music-volume-container">
        <span class="music-volume-icon">🔊</span>
        <input type="range" class="music-volume" id="music-volume" min="0" max="100" value="50">
      </div>
      <div class="music-playlist" id="music-playlist"></div>
      <div id="youtube-player-container"></div>
    </div>
  `;
  
  const contentDiv = musicCard.querySelector('#music-player-content');
  const minimizeBtn = musicCard.querySelector('#music-minimize-btn');
  
  function setExpanded(expanded){
    isExpanded = expanded;
    if(isExpanded){
      contentDiv.style.display = 'block';
      minimizeBtn.textContent = '−';
      minimizeBtn.title = 'Minimize';
      musicCard.classList.remove('minimized');
    }else{
      contentDiv.style.display = 'none';
      minimizeBtn.textContent = '+';
      minimizeBtn.title = 'Expand';
      musicCard.classList.add('minimized');
    }
    localStorage.setItem('music_player_expanded', isExpanded);
  }
  
  minimizeBtn.addEventListener('click', () => {
    setExpanded(!isExpanded);
  });
  
  musicCard.addEventListener('click', (e) => {
    if(e.target.id === 'music-play-btn') MusicPlayer.togglePlayPause();
    if(e.target.id === 'music-next-btn') MusicPlayer.next();
    if(e.target.id === 'music-prev-btn') MusicPlayer.prev();
    if(e.target.id === 'music-shuffle-btn') MusicPlayer.toggleShuffle();
    if(e.target.id === 'music-repeat-btn') MusicPlayer.cycleRepeat();
  });
  
  const progressInput = musicCard.querySelector('#music-progress');
  progressInput.addEventListener('change', (e) => {
    MusicPlayer.seek(e.target.value);
  });
  
  const volumeInput = musicCard.querySelector('#music-volume');
  volumeInput.addEventListener('input', (e) => {
    MusicPlayer.setVolume(e.target.value);
  });
  
  container.appendChild(musicCard);
  container.style.display = 'block';
  
  setExpanded(isExpanded);
  
  setTimeout(() => {
    try{
      MusicPlayer.init('youtube-player-container');
      MusicPlayer.startProgressPolling();
      console.log('Persistent music player initialized');
    }catch(e){
      console.error('Failed to initialize persistent music player:', e);
    }
  }, 500);
}
/* ---------- Home: horizontal panels ---------- */
function renderHome(){
  const daily = Storage.getDaily();
  const progress = formatProgress();
  const recent = Storage.recentActivity();

  main.innerHTML = '';

  const panelsRow = el('div', {class:'home-panels'});

  const panelStreak = el('div', {class:'panel-streak'});
  const streakCard = el('div', {class:'card'}, [
    el('div', {class:'row', html:`<div><div class="subtitle">Good Morning</div><div class="title">Keep up the streak!</div><div class="subtitle">Daily goal: <strong>${daily.goal}</strong></div></div>`})
  ]);
  streakCard.appendChild(el('div', {style:'margin-top:10px'}, el('div', {class:'progress-bar'}, el('i', {style:`width:${progress}%`}))));
  panelStreak.appendChild(streakCard);

  const panelQuick = el('div', {class:'panel-quick'});
  const quickCard = el('div', {class:'card'});
  quickCard.appendChild(el('div', {class:'title', html:'Quick Actions'}));

  const qaRow = el('div', {class:'quick-actions-row', style:'margin-top:8px;display:flex;gap:12px;align-items:stretch'});

  function makeAction(route, iconHtml, label){
    const btn = el('button', {
      class:'action-card',
      onclick:()=>{ location.hash = route },
      'aria-label': label
    });
    const icon = el('div', {class:'action-icon', html: iconHtml});
    const text = el('div', {class:'action-label', html: label});
    btn.appendChild(icon);
    btn.appendChild(text);
    return btn;
  }

  qaRow.appendChild(makeAction('#/english', '<img src="icons/book.svg" style="width:28px;height:28px" alt="">', 'Learn English'));
  qaRow.appendChild(makeAction('#/chinese', '<img src="icons/flash.svg" style="width:28px;height:28px" alt="">', 'Learn Chinese'));
  // NEW: Russian language support
  qaRow.appendChild(makeAction('#/russian', '<img src="icons/book.svg" style="width:28px;height:28px" alt="">', 'Learn Russian'));
  qaRow.appendChild(makeAction('#/flashcards', '<img src="icons/flashcards.svg" style="width:28px;height:28px" alt="">', 'Flashcards'));
  qaRow.appendChild(makeAction('#/quiz', '<img src="icons/check.svg" style="width:28px;height:28px" alt="">', 'Quiz'));

  quickCard.appendChild(qaRow);
  panelQuick.appendChild(quickCard);

  const panelRecent = el('div', {class:'panel-recent'});
  const recentCard = el('div', {class:'card'});
  recentCard.appendChild(el('div', {class:'title', html:'Recent Activity'}));  
  recentCard.appendChild(el('div', {class:'subtitle', html: (recent.length ? '' : 'No recent activity yet. Start learning!') }));
  const recentList = el('div', {id:'recent-list', style:'margin-top:8px'});
  if(recent.length){
    recentList.innerHTML = recent.slice(0,3).map(x=>{
      const t = new Date(x.time).toLocaleString();
      const label = x.type ? x.type.charAt(0).toUpperCase()+x.type.slice(1) : 'Activity';
      return `<div style="padding:6px;border-radius:10px;margin-bottom:8px;background:rgba(255,255,255,0.02)"><strong style="display:block">${label}</strong><div class="subtitle">${x.detail || ''}</div><small class="subtitle">${t}</small></div>`;
    }).join('');
  }
  recentCard.appendChild(recentList);
  panelRecent.appendChild(recentCard);

  const gridWrapper = el('div', {class:'home-panels-grid'});
  
  const topRow = el('div', {class:'home-panels-top'});
  topRow.appendChild(panelStreak);
  topRow.appendChild(panelQuick);
  gridWrapper.appendChild(topRow);
  
  const bottomRow = el('div', {class:'home-panels-bottom'});
  bottomRow.appendChild(panelRecent);
  gridWrapper.appendChild(bottomRow);
  
  const leftWrapper = el('div', {style:'flex:1;'});
  leftWrapper.appendChild(gridWrapper);
  
  const rightColumn = el('div', {class:'home-right', style:'margin-left:var(--card-gap-horizontal);min-width:300px;'});
  const statsCard = el('div', {class:'card'});
  statsCard.appendChild(el('div', {id:'mini-stats'}));
  rightColumn.appendChild(statsCard);

  const dashboardWrapper = el('div', {class:'home-wrapper', style:'display:flex;gap:var(--card-gap-horizontal);align-items:flex-start'});
  dashboardWrapper.appendChild(leftWrapper);
  dashboardWrapper.appendChild(rightColumn);

  main.appendChild(dashboardWrapper);



  renderMiniStats(document.getElementById('mini-stats'));
}

/* ---------- Vocabulary pages (English, Chinese, Russian) with Add form ---------- */
function renderVocab(lang='english'){
  const isEnglish = (lang === 'english');
  const isRussian = (lang === 'russian');

  // Choose the correct data source
  const sourceArray = isEnglish ? ENGLISH_DATA : isRussian ? RUSSIAN_DATA : CHINESE_DATA;

  // Build stable-key mapping (use word for english/russian, hanzi for chinese)
  const dataWithIndex = sourceArray.map((it) => {
    const stableKey = isEnglish || isRussian ? (it.word || '') : (it.hanzi || '');
    return { stableKey, item: it };
  });

  // State for filtering
  let query = '';

  // Helpers to read Storage sets each render
  const getFavoritesSet = () => new Set(Storage.getFavorites(lang));
  const getLearnedSet = () => new Set(Storage.getLearned(lang));

  // Root content holder
  main.innerHTML = '';

  // Container column
  const wrapper = el('div', { class: 'column' });

  // Add / Add form card
  const formCard = el('div', { class: 'card' });
  formCard.appendChild(el('div', { class: 'title' }, isEnglish ? 'Add Vocabulary' : isRussian ? 'Add Russian Vocabulary' : 'Add Chinese Vocabulary'));

  const form = el('form', { style: 'margin-top:8px;display:flex;flex-direction:column;gap:8px' });

  // English add form
  if (isEnglish) {
    const inputWord = el('input', { type: 'text', placeholder: 'Word (English)', required: true });
    const inputMeaning = el('input', { type: 'text', placeholder: 'Meaning (Vietnamese)', required: true });
    const submit = el('button', { class: 'control-btn', type: 'submit' }, 'Save');
    form.appendChild(inputWord); form.appendChild(inputMeaning); form.appendChild(submit);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const word = inputWord.value.trim();
  const meaning = inputMeaning.value.trim();
  if (!word || !meaning) {
    showFormError(form, 'Please enter the word and meaning.');
    return;
  }

  submit.disabled = true;
  submit.textContent = 'Saving...';

  const item = { word, ipa: '', meaning, translation: '' };

  // Try to fetch IPA via Wiktionary (best-effort)
  try{
    const ph = await fetchRussianPhonetics(word);
    if(ph) item.ipa = ph;
  }catch(err){
    console.warn('Russian IPA fetch failed for', word, err);
  }

  // Persist the user vocab (with IPA if found)
  Storage.addUserVocab('russian', item);
  RUSSIAN_DATA.push(item);
  Storage.addActivity({ type: 'russian', detail: `Added ${word}` });

  inputWord.value = '';
  inputMeaning.value = '';
  submit.disabled = false;
  submit.textContent = 'Save';

  showFormSuccess(form, `Added "${word}" ✓`);
  setTimeout(() => renderVocab('russian'), 300);
});

  } else if (isRussian) {
    // Russian add form
    const inputWord = el('input', { type: 'text', placeholder: 'Word (Russian)', required: true });
    const inputMeaning = el('input', { type: 'text', placeholder: 'Meaning (Vietnamese)', required: true });
    const submit = el('button', { class: 'control-btn', type: 'submit' }, 'Save');
    form.appendChild(inputWord); form.appendChild(inputMeaning); form.appendChild(submit);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const word = inputWord.value.trim();
      const meaning = inputMeaning.value.trim();
      if (!word || !meaning) {
        showFormError(form, 'Please enter the word and meaning.');
        return;
      }

      submit.disabled = true;
      submit.textContent = 'Saving...';

      const item = { word, ipa: '', meaning, translation: '' };
      // Optionally try a future RU IPA fetch; for now we skip auto-IPA.

      Storage.addUserVocab('russian', item);
      RUSSIAN_DATA.push(item);
      Storage.addActivity({ type: 'russian', detail: `Added ${word}` });

      inputWord.value = '';
      inputMeaning.value = '';
      submit.disabled = false;
      submit.textContent = 'Save';

      showFormSuccess(form, `Added "${word}" ✓`);
      setTimeout(() => renderVocab('russian'), 300);
    });

  } else {
    // Chinese add form (unchanged)
    const inputHanzi = el('input', {
      type: 'text',
      placeholder: 'Chinese Word',
      required: true
    });

    const inputMeaning = el('input', {
      type: 'text',
      placeholder: 'Meaning (Vietnamese)',
      required: true
    });

    const submit = el('button', {
      class: 'control-btn',
      type: 'submit'
    }, 'Save');

    form.appendChild(inputHanzi);
    form.appendChild(inputMeaning);
    form.appendChild(submit);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      const hanzi = inputHanzi.value.trim();
      const meaning = inputMeaning.value.trim();

      if (!hanzi || !meaning) {
        showFormError(form, 'Please enter the Chinese word and meaning.');
        return;
      }

      submit.disabled = true;
      submit.textContent = 'Saving...';

      const item = {
        hanzi,
        pinyin: '',
        meaning
      };

      try {
        // Generate pinyin
        let pinyin = await fetchChinesePinyin(hanzi);

        if (!pinyin || pinyin.trim() === '') {
          if (Array.isArray(CHINESE_DATA)) {
            const parts = [];

            for (const ch of hanzi) {
              const exact = CHINESE_DATA.find(v => v.hanzi === ch);

              if (exact && exact.pinyin) {
                parts.push(exact.pinyin);
                continue;
              }

              const contain = CHINESE_DATA.find(v =>
                v.hanzi &&
                v.hanzi.includes(ch) &&
                v.pinyin
              );

              if (contain) {
                parts.push(contain.pinyin.split(' ')[0]);
              }
            }

            pinyin = parts.join(' ');
          }
        }

        item.pinyin = (pinyin || '').trim().replace(/\s+/g, ' ');

      } catch (err) {
        console.warn(err);
        item.pinyin = '';
      }

      Storage.addUserVocab('chinese', item);
      CHINESE_DATA.push(item);

      Storage.addActivity({
        type: 'chinese',
        detail: `Added ${hanzi}`
      });

      inputHanzi.value = '';
      inputMeaning.value = '';

      submit.disabled = false;
      submit.textContent = 'Save';

      showFormSuccess(form, `Added "${hanzi}" ✓`);

      setTimeout(() => {
        renderVocab('chinese');
      }, 300);
    });
  }

  formCard.appendChild(form);
  wrapper.appendChild(formCard);

  // Search panel
  const searchCard = el('div', { class: 'card', style: 'margin-top:10px; display:flex; align-items:center; gap:10px; flex-wrap:wrap;' });
  const searchLabel = el('div', { class: 'subtitle' }, 'Search');
  const searchInput = el('input', { type: 'search', placeholder: isEnglish ? 'Search English word / meaning / IPA / example' : isRussian ? 'Search Russian word / meaning / IPA / translation' : 'Search Chinese word / meaning / pinyin / example', style: 'flex:1; padding:8px 10px; border-radius:10px; border:1px solid var(--card-border);' });
  searchCard.appendChild(searchLabel);
  searchCard.appendChild(searchInput);
  wrapper.appendChild(searchCard);

  // Vocabulary list card (grid)
  const listCard = el('div', { class: 'card', style: 'margin-top:10px' });
  const headerRow = el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' });
  const titleCol = el('div', {}, [
    el('div', { class: 'title' }, isEnglish ? 'Vocabulary' : isRussian ? 'Русский — Словарь' : '词汇'),
    el('div', { class: 'subtitle', style: 'margin-bottom:6px' }, isEnglish ? 'All words' : isRussian ? '' : '所有词语')
  ]);
  const actionsCol = el('div', { style: 'display:flex;gap:8px;align-items:center' });
  const favoritesBtn = el('button', { class: 'small-btn', title: 'Show favorites' }, 'Favorites');
  const learnedBtn = el('button', { class: 'small-btn', title: 'Show learned' }, 'Learned');
  actionsCol.appendChild(favoritesBtn);
  actionsCol.appendChild(learnedBtn);
  headerRow.appendChild(titleCol);
  headerRow.appendChild(actionsCol);
  listCard.appendChild(headerRow);

  const grid = el('div', { class: 'vocab-grid', id: 'vocab-grid' });
  listCard.appendChild(grid);
  wrapper.appendChild(listCard);
  main.appendChild(wrapper);

  // Helper: create a vocab cell
function createCell(obj) {
  const item = obj.item;
  const id = `${lang}_${obj.stableKey}`;

  const userVocabList = Storage.getUserVocab(lang) || [];
  const isUserAdded = userVocabList.some(uv => {
    if (isEnglish || isRussian) return uv.word === (item.word || '');
    return uv.hanzi === (item.hanzi || '');
  });

  const cell = el('div', { class: 'vocab-cell' });

  // content values (handles english / russian / chinese)
  const word = (isEnglish || isRussian) ? (item.word || '—') : (item.hanzi || '—');
  const ipaText = isEnglish ? (item.ipa || '') : (isRussian ? (item.ipa || '') : (item.pinyin || ''));
  const meaning = item.meaning || '(no meaning)';
  const translation = item.translation || '';

  // word line
  const wordLine = el('div', { class: 'vocab-word' }, word);
  cell.appendChild(wordLine);

  // ipa line (if already present)
  if (ipaText) {
    const ipaLine = el('div', { class: 'vocab-ipa' }, ipaText);
    cell.appendChild(ipaLine);
  }

  // meaning + optional translation
  const meaningLine = el('div', { class: 'vocab-meaning' }, meaning + (translation ? ` · ${translation}` : ''));
  cell.appendChild(meaningLine);

  // action buttons container
  const actions = el('div', { class: 'vocab-cell-actions' });

  // play pronunciation
  const playBtn = el('button', { class: 'small-btn', title: 'Play pronunciation' },
    el('img', { src: 'icons/speaker.svg', style: 'width:18px;height:18px' })
  );
  playBtn.addEventListener('click', () => {
    if (isEnglish) Speech.speak(item.word, 'en-US', 0.95);
    else if (isRussian) Speech.speak(item.word, 'ru-RU', 0.95);
    else Speech.speak(item.hanzi, 'zh-CN', 0.95);
  });
  actions.appendChild(playBtn);

  // favorite button
  const favBtn = el('button', { class: 'small-btn', title: 'Favorite' });
  favBtn.innerHTML = `<img src="icons/heart.svg" style="width:18px;height:18px">`;
  if (new Set(Storage.getFavorites(lang)).has(id)) favBtn.classList.add('icon-active');
  favBtn.addEventListener('click', () => {
    Storage.toggleFavorite(lang, id);
    Storage.addActivity({ type: lang, detail: `Toggled favorite ${isEnglish || isRussian ? item.word : item.hanzi}` });
    renderGrid();
  });
  actions.appendChild(favBtn);

  // mark learned button
  const learnedSet = new Set(Storage.getLearned(lang));
  const learnBtn = el('button', { class: 'small-btn', title: 'Mark learned' },
    el('img', { src: 'icons/check.svg', style: 'width:18px;height:18px' })
  );
  if (learnedSet.has(id)) learnBtn.classList.add('icon-active');
  learnBtn.addEventListener('click', () => {
    Storage.toggleLearned(lang, id);
    if (!learnedSet.has(id)) {
      Storage.updateDaily(1);
      Storage.updateStreak();
      Storage.addActivity({ type: lang, detail: `Learned ${isEnglish || isRussian ? item.word : item.hanzi}` });
    }
    renderGrid();
  });
  actions.appendChild(learnBtn);

  // delete (only for user-added items)
  const deleteBtn = el('button', {
    class: 'small-btn delete-btn',
    title: 'Delete vocabulary',
    style: isUserAdded ? 'display:flex' : 'display:none'
  }, el('img', { src: 'icons/trash.svg', style: 'width:18px;height:18px' }));

  deleteBtn.addEventListener('click', () => {
    const itemName = isEnglish || isRussian ? item.word : item.hanzi;
    const stableKey = isEnglish || isRussian ? item.word : item.hanzi;

    showDeleteConfirmation(itemName, () => {
      Storage.deleteUserVocab(lang, stableKey);
      Storage.removeFavorite(lang, id);
      Storage.removeLearned(lang, id);

      // Remove from the source array in memory so grid updates reflect deletion
      const idx = sourceArray.findIndex(w => {
        return (isEnglish || isRussian) ? (w.word === stableKey) : (w.hanzi === stableKey);
      });
      if (idx !== -1) sourceArray.splice(idx, 1);

      Storage.addActivity({ type: lang, detail: `Deleted ${itemName}` });
      renderGrid();
    });
  });
  actions.appendChild(deleteBtn);

  cell.appendChild(actions);

  // LAZY IPA FILL: if Russian item lacks ipa, try to fetch it and update UI + storage
  if (isRussian && (!item.ipa || item.ipa.trim() === '')) {
    (async () => {
      try {
        const ph = await fetchRussianPhonetics(item.word);
        if (ph && ph.trim()) {
          item.ipa = ph.trim();

          // Update or insert ipa line in DOM
          let existingIpa = cell.querySelector('.vocab-ipa');
          if (existingIpa) {
            existingIpa.textContent = item.ipa;
          } else {
            const newIpaLine = el('div', { class: 'vocab-ipa' }, item.ipa);
            // Insert after the word line
            if (wordLine.nextSibling) cell.insertBefore(newIpaLine, wordLine.nextSibling);
            else cell.appendChild(newIpaLine);
          }

          // Persist to user storage if this is a user-added entry; otherwise, attempt to update user list if present
          try {
            if (typeof Storage.updateUserVocab === 'function') {
              // Try to update persisted user record (best-effort)
              Storage.updateUserVocab('russian', item.word, { ipa: item.ipa });
            } else {
              // no-op if updateUserVocab doesn't exist; the in-memory item has been updated
            }
          } catch (e) {
            console.warn('Could not persist updated Russian IPA for', item.word, e);
          }
        }
      } catch (e) {
        console.warn('Lazy Russian IPA fetch failed for', item.word, e);
      }
    })();
  }

  return cell;
}

  // Render function for the grid (filters based on query)
  function renderGrid() {
    grid.innerHTML = '';
    const favorites = getFavoritesSet();
    const learned = getLearnedSet();

    const normalizedQuery = (query || '').trim().toLowerCase();

    const filtered = dataWithIndex.filter(obj => {
      const it = obj.item;
      if (!normalizedQuery) return true;
      const q = normalizedQuery;
      const fields = [];
      if (isEnglish) {
        fields.push(it.word || '');
        fields.push(it.ipa || '');
        fields.push(it.meaning || '');
        fields.push(it.example || '');
        fields.push(it.translation || '');
      } else if (isRussian) {
        fields.push(it.word || '');
        fields.push(it.ipa || '');
        fields.push(it.meaning || '');
        fields.push(it.translation || '');
      } else {
        fields.push(it.hanzi || '');
        fields.push(it.pinyin || '');
        fields.push(it.meaning || '');
        fields.push(it.example || '');
      }
      return fields.some(f => ('' + f).toLowerCase().includes(q));
    });

    filtered.forEach((obj) => {
      grid.appendChild(createCell(obj));
    });

    if (filtered.length === 0) {
      grid.appendChild(el('div', { class: 'subtitle', style: 'grid-column: 1 / -1; text-align:center; padding: 18px;' }, 'No results. Try a different search.'));
    }
  }

  // Show favorites panel
  function showFavorites() {
    main.innerHTML = '';
    const favIds = Storage.getFavorites(lang) || [];
    const favCard = el('div', { class: 'card' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, [
        el('div', {}, [ el('div', { class: 'title' }, 'Favorites'), el('div', { class: 'subtitle' }, 'Your favorite words') ]),
        el('div', {}, [ el('button', { class: 'small-btn', onclick: () => renderVocab(lang) }, 'Back') ])
      ])
    ]);
    main.appendChild(favCard);

    const favGrid = el('div', { class: 'vocab-grid', style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-top:10px;' });
    favCard.appendChild(favGrid);

    if (favIds.length === 0) {
      favGrid.appendChild(el('div', { class: 'subtitle', style: 'padding:18px' }, 'No favorites yet'));
      return;
    }

    favIds.forEach(fid => {
      const parts = fid.split(`${lang}_`);
      const stableKey = parts.length > 1 ? parts[1] : fid;
      const obj = dataWithIndex.find(d => d.stableKey === stableKey);
      if (obj) favGrid.appendChild(createCell(obj));
    });
  }

  // Show learned panel
  function showLearned() {
    main.innerHTML = '';
    const learnedIds = Storage.getLearned(lang) || [];
    const learnedCard = el('div', { class: 'card' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, [
        el('div', {}, [ el('div', { class: 'title' }, 'Learned'), el('div', { class: 'subtitle' }, 'Words you marked as learned') ]),
        el('div', {}, [ el('button', { class: 'small-btn', onclick: () => renderVocab(lang) }, 'Back') ])
      ])
    ]);
    main.appendChild(learnedCard);

    const learnedGrid = el('div', { class: 'vocab-grid', style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-top:10px;' });
    learnedCard.appendChild(learnedGrid);

    if (learnedIds.length === 0) {
      learnedGrid.appendChild(el('div', { class: 'subtitle', style: 'padding:18px' }, 'No learned words yet'));
      return;
    }

    learnedIds.forEach(lid => {
      const parts = lid.split(`${lang}_`);
      const stableKey = parts.length > 1 ? parts[1] : lid;
      const obj = dataWithIndex.find(d => d.stableKey === stableKey);
      if (obj) learnedGrid.appendChild(createCell(obj));
    });
  }

  // wire the header buttons
  favoritesBtn.addEventListener('click', showFavorites);
  learnedBtn.addEventListener('click', showLearned);

  // Wire up the search input with debounce for performance
  let debounceTimer = null;
  searchInput.addEventListener('input', (e) => {
    query = e.target.value;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      renderGrid();
    }, 160);
  });

  // initial render
  renderGrid();

  // Initialize music player as before
  setTimeout(() => {
    MusicPlayer.init('youtube-player-container');
    MusicPlayer.startProgressPolling();
  }, 100);
}
/* Other views unchanged from original (flashcards, quiz, ipa, pinyin, statistics) */
/* For brevity, reuse earlier implementations: renderFlashcards, renderIPA, renderPinyin, renderQuiz, renderStatistics are expected to exist below or earlier in file; include minimal implementations if necessary. */

/* simplified flashcard/ipa/pinyin/stats implementations (preserve original behavior) */

function renderFlashcards(){
  // This function centers the flashcards page while preserving all existing flashcard logic.
  // It creates a centered container (.flashcards-page) and renders the usual flashcard UI inside it.

  let lang = 'english';

  // pool: will be built from the chosen language data
  let pool = [];
  let index = 0;
  let flipped = false;
  const favoritesOnly = {val:false};
  const learnedOnly = {val:false};

  function buildPool(){
    const src = (lang === 'english') ? ENGLISH_DATA : (lang === 'russian' ? RUSSIAN_DATA : CHINESE_DATA);
    pool = src.map((it,i)=>({
      id:`${lang}_${i}`,
      front: (lang === 'english' || lang === 'russian') ? (it.word || '') : (it.hanzi || ''),
      subtitle: (lang === 'chinese' ? (it.pinyin || '') : (lang === 'russian' ? (it.ipa || '') : (it.ipa || ''))),
      back: it.meaning || '',
      raw: it
    }));
    if(favoritesOnly.val){
      const favs = new Set(Storage.getFavorites(lang));
      pool = pool.filter(p => favs.has(p.id));
    }
    if(learnedOnly.val){
      const learned = new Set(Storage.getLearned(lang));
      pool = pool.filter(p => learned.has(p.id));
    }
    if(pool.length === 0) index = 0;
    else index = Math.min(index, pool.length - 1);
  }

  function shuffle(){ pool.sort(()=>Math.random()-0.5); index=0; renderCard(); }
  function next(){ if(index < pool.length-1) index++; else index=0; flipped=false; renderCard(); }
  function prev(){ if(index>0) index--; else index=pool.length-1; flipped=false; renderCard(); }
  function random(){ index = Math.floor(Math.random()*Math.max(pool.length,1)); flipped=false; renderCard(); }
  function toggleFlip(){ flipped = !flipped; cardInner.classList.toggle('flipped', flipped); }

  // Build the page: a centered page wrapper with the flashcard UI inside
  main.innerHTML = '';

  const page = el('div', {class:'flashcards-page'});

  const containerCard = el('div', {class:'card flashcard-container'});

  const header = el('div', {class:'row', html:`<div><div class="title">Flashcards</div><div class="subtitle">Flip and practice</div></div>`});
  containerCard.appendChild(header);

  // Control panel (language select + filters)
  const ctl = el('div', {class:'card', style:'margin-top:10px; display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap'}, []);
  const langSelect = el('select', {style:'padding:6px;border-radius:8px'});
  langSelect.appendChild(el('option', {value:'english'}, 'English'));
  langSelect.appendChild(el('option', {value:'chinese'}, 'Chinese'));
  langSelect.appendChild(el('option', {value:'russian'}, 'Russian'));
  langSelect.value = lang;
  langSelect.addEventListener('change', (e)=>{
    lang = e.target.value;
    buildPool();
    renderCard();
  });

  const favLabel = el('label', {style:'display:flex;align-items:center;gap:6px'}, [
    el('input', {type:'checkbox', onchange:(e)=>{favoritesOnly.val=e.target.checked; buildPool(); renderCard();}}),
    'Favorites only'
  ]);
  const learnedLabel = el('label', {style:'display:flex;align-items:center;gap:6px'}, [
    el('input', {type:'checkbox', onchange:(e)=>{learnedOnly.val=e.target.checked; buildPool(); renderCard();}}),
    'Learned only'
  ]);
  ctl.appendChild(langSelect); ctl.appendChild(favLabel); ctl.appendChild(learnedLabel);
  containerCard.appendChild(ctl);

  // Flashcard area (centered)
  const flashArea = el('div', {class:'flashcard-area', style:'display:flex;flex-direction:column;align-items:center;justify-content:center;margin-top:12px'});
  const fcard = el('div', {class:'flashcard'});
  const cardInner = el('div', {class:'flip-card-inner'});
  const front = el('div', {class:'flip-front card-face'}, '');
  const back = el('div', {class:'flip-back card-face'}, '');
  cardInner.appendChild(front); cardInner.appendChild(back);
  fcard.appendChild(cardInner);
  flashArea.appendChild(fcard);

  // Controls row: centered
  const controls = el('div', {class:'controls', style:'display:flex;gap:10px;justify-content:center;margin-top:12px'});
  const prevBtn = el('button', {class:'control-btn', onclick:()=>{prev();}}, 'Previous');
  const flipBtn = el('button', {class:'control-btn', onclick:()=>{toggleFlip();}}, 'Flip');
  const nextBtn = el('button', {class:'control-btn', onclick:()=>{next();}}, 'Next');
  const shuffleBtn = el('button', {class:'control-btn', onclick:()=>{shuffle();}}, 'Shuffle');
  const randomBtn = el('button', {class:'control-btn', onclick:()=>{random();}}, 'Random');
  controls.appendChild(prevBtn); controls.appendChild(flipBtn); controls.appendChild(nextBtn); controls.appendChild(shuffleBtn); controls.appendChild(randomBtn);
  flashArea.appendChild(controls);

  containerCard.appendChild(flashArea);
  page.appendChild(containerCard);
  main.appendChild(page);

  // Initialize pool and render
  buildPool();

  function renderCard(){
    if(pool.length===0){
      front.innerHTML = `<div class="title">No cards</div><div class="subtitle">Try changing filters</div>`;
      back.innerHTML = '';
      cardInner.classList.remove('flipped');
      return;
    }
    const p = pool[index];
    // show front with optional subtitle (pinyin for chinese, ipa for russian, ipa for english if present)
    const subtitleText = p.subtitle || '';
    front.innerHTML = `<div class="title">${p.front}</div><div class="subtitle">${subtitleText}</div>`;
    back.innerHTML = `<div class="title">${p.back}</div>`;
    cardInner.classList.toggle('flipped', flipped);
  }

  renderCard();
}

function renderIPA(){
  // Professional IPA chart layout: grid of square cells
  const ipaList = [
    {s:'i', ex:'see'}, {s:'ɪ', ex:'sit'}, {s:'e', ex:'bed'}, {s:'æ', ex:'cat'},
    {s:'ɑ', ex:'father'}, {s:'ɒ', ex:'lot'}, {s:'ɔ', ex:'thought'}, {s:'ʊ', ex:'put'},
    {s:'u', ex:'food'}, {s:'ʌ', ex:'cup'}, {s:'ə', ex:'about'}, {s:'ɜː', ex:'bird'},
    {s:'p', ex:'pen'}, {s:'b', ex:'bat'}, {s:'t', ex:'two'}, {s:'d', ex:'do'}, {s:'k', ex:'car'},
    {s:'g', ex:'go'}, {s:'f', ex:'fat'}, {s:'v', ex:'very'}, {s:'s', ex:'see'}, {s:'z', ex:'zero'},
    {s:'ʃ', ex:'she'}, {s:'ʒ', ex:'vision'}, {s:'h', ex:'hat'}, {s:'m', ex:'man'}, {s:'n', ex:'no'},
    {s:"ŋ", ex:'sing'}, {s:'l', ex:'light'}, {s:'r', ex:'red'}, {s:'tʃ', ex:'chip'}, {s:'dʒ', ex:'judge'}
  ];

  main.innerHTML = `<div class="card"><div class="title">IPA Chart</div><div class="subtitle">Click a symbol to hear it</div><div style="margin-top:10px" class="ipa-grid" id="ipa-grid"></div></div>`;
  const grid = document.getElementById('ipa-grid');
  // create uniform cells
  ipaList.forEach(it => {
    const cell = document.createElement('div');
    cell.className = 'ipa-cell';
    cell.setAttribute('role','button');
    cell.setAttribute('tabindex','0');
cell.innerHTML = `<div class="ipa-symbol">${it.s}</div>`;
cell.addEventListener('click', ()=> Speech.speak(it.s, 'en-US', 0.95));
cell.addEventListener('keypress', (e)=>{ if(e.key==='Enter' || e.key===' ') Speech.speak(it.s, 'en-US', 0.95); });    grid.appendChild(cell);
  });
}

function renderPinyin(){
  main.innerHTML = '<div class="card"><div class="title">Chinese Pinyin Chart</div><div class="subtitle">Click a header to hear pronunciation.</div><div id="pinyin-table-wrapper"></div></div>';
  
  const wrapper = document.getElementById('pinyin-table-wrapper');
  
  const finals = ['a', 'o', 'e', 'i', 'u', 'ü', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'ong'];
  
  const rows = [
    { initial: 'b', cells: { a: 'ba', o: 'bo', i: 'bi', u: 'bu', ai: 'bai', ei: 'bei', ao: 'bao', ou: 'bou', an: 'ban', en: 'ben', ang: 'bang', eng: 'beng' } },
    { initial: 'p', cells: { a: 'pa', o: 'po', i: 'pi', u: 'pu', ai: 'pai', ei: 'pei', ao: 'pao', ou: 'pou', an: 'pan', en: 'pen', ang: 'pang', eng: 'peng' } },
    { initial: 'm', cells: { a: 'ma', o: 'mo', e: 'me', i: 'mi', u: 'mu', ai: 'mai', ei: 'mei', ao: 'mao', ou: 'mou', an: 'man', en: 'men', ang: 'mang', eng: 'meng' } },
    { initial: 'f', cells: { a: 'fa', o: 'fo', u: 'fu', ai: 'fai', ei: 'fei', ao: 'fao', ou: 'fou', an: 'fan', en: 'fen', ang: 'fang', eng: 'feng' } },
    { initial: 'd', cells: { a: 'da', o: 'duo', e: 'de', i: 'di', u: 'du', ai: 'dai', ei: 'dei', ao: 'dao', ou: 'dou', an: 'dan', en: 'den', ang: 'dang', eng: 'deng', ong: 'dong' } },
    { initial: 't', cells: { a: 'ta', o: 'tuo', e: 'te', i: 'ti', u: 'tu', ai: 'tai', ei: 'tei', ao: 'tao', ou: 'tou', an: 'tan', en: 'ten', ang: 'tang', eng: 'teng', ong: 'tong' } },
    { initial: 'n', cells: { a: 'na', o: 'nuo', e: 'ne', i: 'ni', u: 'nu', ai: 'nai', ei: 'nei', ao: 'nao', ou: 'nou', an: 'nan', en: 'nen', ang: 'nang', eng: 'neng', ong: 'nong' } },
    { initial: 'l', cells: { a: 'la', o: 'luo', e: 'le', i: 'li', u: 'lu', ai: 'lai', ei: 'lei', ao: 'lao', ou: 'lou', an: 'lan', en: 'len', ang: 'lang', eng: 'leng', ong: 'long' } },
    { initial: 'g', cells: { a: 'ga', o: 'guo', e: 'ge', u: 'gu', ai: 'gai', ei: 'gei', ao: 'gao', ou: 'gou', an: 'gan', en: 'gen', ang: 'gang', eng: 'geng', ong: 'gong' } },
    { initial: 'k', cells: { a: 'ka', o: 'kuo', e: 'ke', u: 'ku', ai: 'kai', ei: 'kei', ao: 'kao', ou: 'kou', an: 'kan', en: 'ken', ang: 'kang', eng: 'keng', ong: 'kong' } },
    { initial: 'h', cells: { a: 'ha', o: 'huo', e: 'he', u: 'hu', ai: 'hai', ei: 'hei', ao: 'hao', ou: 'hou', an: 'han', en: 'hen', ang: 'hang', eng: 'heng', ong: 'hong' } },
    { initial: 'j', cells: { i: 'ji', u: 'ju', ü: 'jü', an: 'jan', en: 'jen', ang: 'jang', eng: 'jeng', ong: 'jong' } },
    { initial: 'q', cells: { i: 'qi', u: 'qu', ü: 'qü', an: 'qan', en: 'qen', ang: 'qang', eng: 'qeng', ong: 'qong' } },
    { initial: 'x', cells: { i: 'xi', u: 'xu', ü: 'xü', an: 'xan', en: 'xen', ang: 'xang', eng: 'xeng', ong: 'xong' } },
    { initial: 'zh', cells: { a: 'zha', o: 'zhuo', e: 'zhe', i: 'zhi', u: 'zhu', ai: 'zhai', ei: 'zhei', ao: 'zhao', ou: 'zhou', an: 'zhan', en: 'zhen', ang: 'zhang', eng: 'zheng', ong: 'zhong' } },
    { initial: 'ch', cells: { a: 'cha', o: 'chuo', e: 'che', i: 'chi', u: 'chu', ai: 'chai', ei: 'chei', ao: 'chao', ou: 'chou', an: 'chan', en: 'chen', ang: 'chang', eng: 'cheng', ong: 'chong' } },
    { initial: 'sh', cells: { a: 'sha', o: 'shuo', e: 'she', i: 'shi', u: 'shu', ai: 'shai', ei: 'shei', ao: 'shao', ou: 'shou', an: 'shan', en: 'shen', ang: 'shang', eng: 'sheng', ong: 'shong' } },
    { initial: 'r', cells: { a: 'ra', o: 'ruo', e: 're', i: 'ri', u: 'ru', ai: 'rai', ei: 'rei', ao: 'rao', ou: 'rou', an: 'ran', en: 'ren', ang: 'rang', eng: 'reng', ong: 'rong' } },
    { initial: 'z', cells: { a: 'za', o: 'zuo', e: 'ze', i: 'zi', u: 'zu', ai: 'zai', ei: 'zei', ao: 'zao', ou: 'zou', an: 'zan', en: 'zen', ang: 'zang', eng: 'zeng', ong: 'zong' } },
    { initial: 'c', cells: { a: 'ca', o: 'cuo', e: 'ce', i: 'ci', u: 'cu', ai: 'cai', ei: 'cei', ao: 'cao', ou: 'cou', an: 'can', en: 'cen', ang: 'cang', eng: 'ceng', ong: 'cong' } },
    { initial: 's', cells: { a: 'sa', o: 'suo', e: 'se', i: 'si', u: 'su', ai: 'sai', ei: 'sei', ao: 'sao', ou: 'sou', an: 'san', en: 'sen', ang: 'sang', eng: 'seng', ong: 'song' } },
    { initial: 'y', cells: { a: 'ya', o: 'yo', e: 'ye', i: 'yi', u: 'yu', ü: 'yü', ai: 'yai', ei: 'yei', ao: 'yao', ou: 'you', an: 'yan', en: 'yen', ang: 'yang', eng: 'ying', ong: 'yong' } },
    { initial: 'w', cells: { a: 'wa', o: 'wo', u: 'wu', ai: 'wai', ei: 'wei', ao: 'wao', ou: 'wu', an: 'wan', en: 'wen', ang: 'wang', eng: 'weng', ong: 'wong' } }
  ];

  const table = el('div', { class: 'pinyin-table' });

  // Header row
  const headerRow = el('div', { class: 'pinyin-row pinyin-header-row' });
  headerRow.appendChild(el('div', { class: 'pinyin-cell pinyin-header-cell pinyin-corner' }));
  finals.forEach(f => {
    const headerCell = el('div', { class: 'pinyin-cell pinyin-header-cell' }, f);
    headerCell.addEventListener('click', () => Speech.speak(f, 'zh-CN', 0.95));
    headerRow.appendChild(headerCell);
  });
  table.appendChild(headerRow);

  // Data rows
  rows.forEach(row => {
    const rowEl = el('div', { class: 'pinyin-row' });
    
    const initialCell = el('div', { class: 'pinyin-cell pinyin-header-cell pinyin-initial-cell' }, row.initial);
    initialCell.addEventListener('click', () => Speech.speak(row.initial, 'zh-CN', 0.95));
    rowEl.appendChild(initialCell);

    finals.forEach(f => {
      const syllable = row.cells[f];
      const cell = el('div', { class: 'pinyin-cell' + (syllable ? '' : ' pinyin-empty-cell'), }, syllable || '');
      if (syllable) {
        cell.addEventListener('click', () => Speech.speak(syllable, 'zh-CN', 0.95));
      }
      rowEl.appendChild(cell);
    });
    
    table.appendChild(rowEl);
  });

  wrapper.appendChild(table);
}
function renderStatistics(){
  main.innerHTML = `<div id="stats-root"></div>`;
  renderStats(document.getElementById('stats-root'), ENGLISH_DATA, CHINESE_DATA);
}

/* Quiz implementation (unchanged) */
function renderQuiz(){
  // Quiz page: centered layout, language switch, finish dialog
  main.innerHTML = '';

  // Helpers: build items from language
  function buildItems(lang){
    if(lang === 'english'){
      return ENGLISH_DATA.map(it => ({ prompt: it.word || '?', correct: it.meaning || '' }));
    }else if(lang === 'russian'){
      return RUSSIAN_DATA.map(it => ({ prompt: it.word || '?', correct: it.meaning || '' }));
    }else{
      return CHINESE_DATA.map(it => ({ prompt: it.hanzi || '?', correct: it.meaning || '' }));
    }
  }

  // Create centered page wrapper
  const page = el('div', { class: 'quiz-page' });
  const container = el('div', { class: 'card quiz-container' });

  const headerRow = el('div', { class: 'row', style: 'justify-content:space-between;align-items:center' }, [
    el('div', {}, [
      el('div', { class: 'title' }, 'Quiz'),
      el('div', { class: 'subtitle' }, 'Test yourself — switch language to quiz English, Chinese or Russian')
    ]),
    el('div', { style: 'display:flex;gap:8px;align-items:center' }, [])
  ]);

  // Controls: language select, count input, start button
  const langSelect = el('select', { style: 'padding:6px;border-radius:8px' }, [
    el('option', { value: 'english' }, 'English'),
    el('option', { value: 'chinese' }, 'Chinese'),
    el('option', { value: 'russian' }, 'Russian')
  ]);

  const countInput = el('input', { type: 'number', min: 1, max: 50, value: 10, style: 'width:72px;padding:6px;border-radius:8px;text-align:center' });
  const startBtn = el('button', { class: 'control-btn' }, 'Start');

  headerRow.querySelector('div:nth-child(2)').appendChild(langSelect);
  headerRow.querySelector('div:nth-child(2)').appendChild(countInput);
  headerRow.querySelector('div:nth-child(2)').appendChild(startBtn);

  container.appendChild(headerRow);

  const area = el('div', { id: 'quiz-area', style: 'margin-top:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:240px' });
  container.appendChild(area);
  const controls = el('div', { class: 'controls', style: 'margin-top:12px' });
  container.appendChild(controls);

  page.appendChild(container);
  main.appendChild(page);

  let currentLang = langSelect.value;
  let questionCount = Math.max(1, Number(countInput.value) || 10);
  let quiz = null;

  function showQuizResultDialog(score, total){
    const overlay = el('div', { style: 'position:fixed;inset:0;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;z-index:1000' });
    const card = el('div', { class: 'card', style: 'max-width:420px;width:88%;text-align:center;padding:18px' });

    const percent = Math.round((score/Math.max(1,total))*100);
    const success = percent >= 60;
    const emoji = success ? '✅' : '❌';
    const title = el('div', { class: 'title' }, `${emoji} Quiz Finished`);
    const subtitle = el('div', { class: 'subtitle', style: 'margin-top:8px' }, `You scored ${score}/${total} (${percent}%)`);
    const msg = el('div', { style: 'margin-top:12px;color:var(--text-secondary)' }, success ? 'Nice work — keep practicing!' : 'Good attempt. Review the words and try again.');

    const btnRow = el('div', { style: 'display:flex;gap:8px;justify-content:center;margin-top:16px' }, [
      el('button', {
        class: 'control-btn',
        onclick: () => { overlay.remove(); }
      }, 'Close'),
      el('button', {
        class: 'control-btn',
        onclick: () => {
          overlay.remove();
          startQuiz();
        }
      }, 'Restart')
    ]);

    card.appendChild(title); card.appendChild(subtitle); card.appendChild(msg); card.appendChild(btnRow);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  }

  function startQuiz(){
    questionCount = Math.max(1, Math.min(50, Number(countInput.value) || 10));
    currentLang = langSelect.value;
    const items = buildItems(currentLang);
    quiz = createQuiz(items, { count: questionCount });
    renderQuestion();
  }

  function renderQuestion(){
    area.innerHTML = '';
    controls.innerHTML = '';

    if(!quiz || !quiz.current()){
      area.appendChild(el('div', { class: 'subtitle' }, 'No questions available. Check the data or reduce count.'));
      return;
    }

    const q = quiz.current();
    const promptCard = el('div', { style: 'width:100%;max-width:640px;text-align:center' }, [
      el('div', { class: 'title' }, q.question),
      el('div', { class: 'subtitle', style: 'margin-top:8px;margin-bottom:12px' }, 'Choose the correct meaning')
    ]);
    area.appendChild(promptCard);

    const optsWrap = el('div', {
      class: 'quiz-options-grid',
      style: 'width:100%;max-width:640px;margin-top:8px;display:grid;grid-template-columns:repeat(2,1fr);gap:10px'
    });
    q.choices.forEach((choice, idx) => {
      const btn = el('button', { class: 'option-btn', style: 'padding:10px;border-radius:10px' }, choice);
      btn.addEventListener('click', () => {
        optsWrap.querySelectorAll('button').forEach(b => b.disabled = true);
        const res = quiz.answer(idx);
        if(res.correct) btn.classList.add('correct'); else btn.classList.add('wrong');
        const correctBtn = optsWrap.querySelectorAll('button')[q.answerIndex];
        if(correctBtn) correctBtn.classList.add('correct');
        Storage.addQuizResult(res.correct);
        setTimeout(() => {
          if(res.finished){
            showQuizResultDialog(quiz.state.score, quiz.state.questions.length);
          }else{
            renderQuestion();
          }
        }, 700);
      });
      optsWrap.appendChild(btn);
    });
    area.appendChild(optsWrap);

    const progressText = el('div', { class: 'subtitle' }, `Question ${quiz.state.index + 1} / ${quiz.state.questions.length}`);
    controls.appendChild(progressText);

    const restart = el('button', { class: 'control-btn', style: 'margin-left:12px' }, 'Restart Quiz');
    restart.addEventListener('click', () => {
      quiz.start(questionCount);
      renderQuestion();
    });
    controls.appendChild(restart);
  }

  startBtn.addEventListener('click', () => startQuiz());
  langSelect.addEventListener('change', () => {
    area.innerHTML = '';
    controls.innerHTML = '';
  });

  // auto-start with defaults
  startQuiz();
}

function renderScreen(){
  main.innerHTML = "";
  
  // NEW VIDEO POPUP FEATURE
  const screenVideoButton = el('button', {
    class: 'screen-video-btn',
    title: 'Watch video',
    onclick: () => openVideoPopup()
  }, '▶');
  
  main.appendChild(screenVideoButton);
  
  // NEW VIDEO POPUP FEATURE
  function openVideoPopup(){
    const overlay = el('div', {
      class: 'video-popup-overlay',
      onclick: (e) => {
        if(e.target === overlay) closeVideoPopup();
      }
    });
    
    const popup = el('div', { class: 'video-popup' });
    
    const header = el('div', { class: 'video-popup-header' }, [
      el('div', { class: 'video-popup-title' }, 'Video'),
      el('button', {
        class: 'video-popup-close',
        onclick: () => closeVideoPopup()
      }, '✕')
    ]);
    popup.appendChild(header);
    
    const videoContainer = el('div', { class: 'video-popup-content' });
    const video = document.createElement('video');
    video.src = SCREEN_VIDEO_PATH;
    video.controls = true;
    video.autoplay = false;
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.borderRadius = '8px';
    videoContainer.appendChild(video);
    popup.appendChild(videoContainer);
    
    overlay.appendChild(popup);
    document.body.appendChild(overlay);
    
    // Trigger animation
    setTimeout(() => overlay.classList.add('active'), 10);
  }
  
  function closeVideoPopup(){
    const overlay = document.querySelector('.video-popup-overlay');
    if(overlay){
      overlay.classList.remove('active');
      setTimeout(() => overlay.remove(), 300);
    }
  }
}

/* small stats renderer */
function renderMiniStats(container){
  // pass russian data too
  renderStats(container, ENGLISH_DATA, CHINESE_DATA, RUSSIAN_DATA);
}

/* theme and navigation wiring */
function applyTheme(theme){
  if(theme === 'dark') document.body.classList.add('dark');
  else document.body.classList.remove('dark');
  themeIcon.src = theme === 'dark' ? 'icons/sun.svg' : 'icons/moon.svg';
  Storage.setTheme(theme);
}

function initTheme(){
  const t = Storage.getTheme();
  applyTheme(t);
  themeToggle.addEventListener('click', ()=>{
    const cur = document.body.classList.contains('dark') ? 'dark' : 'light';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });
}

function initNav(){
  // --- 1) Wire regular data-route buttons (unchanged behavior) ---
  document.querySelectorAll('[data-route]').forEach(btn=>{
    btn.addEventListener('click', (e)=>{
      const route = btn.getAttribute('data-route');
      if(route){
        // navigate (preserve original behavior)
        location.hash = route;
        // ensure page jumps to top on navigation
        try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch(ex){ window.scrollTo(0,0); }
      }
    });
  });

  // --- 2) Dropdown handling (Language & Alphabet) ---
  const dropdowns = document.querySelectorAll('.nav-item.dropdown');

  // Helper: close all dropdowns and reset inline positioning
  function closeAllDropdowns() {
    dropdowns.forEach(dd => {
      dd.classList.remove('open');
      const panel = dd.querySelector('.dropdown-panel');
      if(panel){
        panel.style.position = '';
        panel.style.left = '';
        panel.style.top = '';
        panel.style.zIndex = '';
      }
      const trigger = dd.querySelector('.dropdown-trigger');
      if(trigger) trigger.setAttribute('aria-expanded', 'false');
    });
  }

  // Click outside closes dropdowns
  document.addEventListener('click', (e) => {
    if(!e.target.closest('.nav-item.dropdown')) {
      closeAllDropdowns();
    }
  });

  // Escape closes dropdowns
  document.addEventListener('keydown', (e) => {
    if(e.key === 'Escape') closeAllDropdowns();
  });

  // Helper: position panel using fixed coordinates anchored to trigger
  function positionPanelFixed(trigger, panel){
    if(!trigger || !panel) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 8;
    let left = rect.left;
    const minLeft = 8;
    const maxRight = window.innerWidth - 8;
    const panelWidth = panel.offsetWidth || Math.max(160, rect.width);
    if(left + panelWidth > maxRight) left = Math.max(minLeft, maxRight - panelWidth);
    const top = rect.bottom + gap;

    panel.style.position = 'fixed';
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    // Ensure panel floats above page content (matches CSS z-index)
    panel.style.zIndex = 11020;
  }

  // Reposition open panels on resize/scroll so they stay anchored to the trigger
  const repositionOpenPanels = () => {
    dropdowns.forEach(dd => {
      if(dd.classList.contains('open')){
        const trigger = dd.querySelector('.dropdown-trigger');
        const panel = dd.querySelector('.dropdown-panel');
        positionPanelFixed(trigger, panel);
      }
    });
  };
  window.addEventListener('resize', repositionOpenPanels);
  window.addEventListener('scroll', repositionOpenPanels, { passive: true });

  // Attach dropdown behaviors to each dropdown
  dropdowns.forEach(drop => {
    const trigger = drop.querySelector('.dropdown-trigger');
    const panel = drop.querySelector('.dropdown-panel');
    if(!trigger || !panel) return;

    let openTimer = null;
    let closeTimer = null;

    // Desktop hover: open/close with small delays to avoid flicker
    drop.addEventListener('mouseenter', () => {
      clearTimeout(closeTimer);
      openTimer = setTimeout(() => {
        closeAllDropdowns();
        drop.classList.add('open');
        trigger.setAttribute('aria-expanded', 'true');
        positionPanelFixed(trigger, panel);
      }, 80);
    });
    drop.addEventListener('mouseleave', () => {
      clearTimeout(openTimer);
      closeTimer = setTimeout(() => {
        drop.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');
        panel.style.position = '';
        panel.style.left = '';
        panel.style.top = '';
        panel.style.zIndex = '';
      }, 120);
    });

    // Click/tap toggles (mobile and pointer devices)
    trigger.addEventListener('click', (ev) => {
      ev.stopPropagation(); // avoid click bubbling closing the panel immediately
      const isOpen = drop.classList.contains('open');
      closeAllDropdowns();
      if(!isOpen){
        drop.classList.add('open');
        trigger.setAttribute('aria-expanded', 'true');
        positionPanelFixed(trigger, panel);
      } else {
        drop.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');
        panel.style.position = '';
        panel.style.left = '';
        panel.style.top = '';
        panel.style.zIndex = '';
      }
    });

    // Keyboard support on trigger: Enter/Space toggles, ArrowDown focuses first item
    trigger.addEventListener('keydown', (e) => {
      if(e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const isOpen = drop.classList.contains('open');
        closeAllDropdowns();
        if(!isOpen){
          drop.classList.add('open');
          trigger.setAttribute('aria-expanded', 'true');
          positionPanelFixed(trigger, panel);
          const firstItem = panel.querySelector('[data-route], button, [role="menuitem"]');
          if(firstItem) firstItem.focus();
        }
      } else if(e.key === 'ArrowDown') {
        e.preventDefault();
        closeAllDropdowns();
        drop.classList.add('open');
        trigger.setAttribute('aria-expanded', 'true');
        positionPanelFixed(trigger, panel);
        const firstItem = panel.querySelector('[data-route], button, [role="menuitem"]');
        if(firstItem) firstItem.focus();
      }
    });

    // Panel items: clicking a menu item should close dropdowns (navigation handled by data-route wiring)
    panel.querySelectorAll('[data-route]').forEach(item => {
      item.addEventListener('click', () => {
        closeAllDropdowns();
        // the data-route click handler (wired above) will handle location.hash change
      });
    });
  });
}
window.addEventListener('hashchange', renderRoute);

function renderRoute(){
  updateNav();
  const hash = location.hash || '#/';
  if(hash === '#/' || hash === ''){
    renderHome();
  }else if(hash.startsWith('#/english')) renderVocab('english');
  else if(hash.startsWith('#/chinese')) renderVocab('chinese');
  // NEW: Russian language support
  else if(hash.startsWith('#/russian')) renderVocab('russian');
  else if(hash.startsWith('#/flashcards')) renderFlashcards();
  else if(hash.startsWith('#/quiz')) renderQuiz();
  else if(hash.startsWith('#/ipa')) renderIPA();
  else if(hash.startsWith('#/pinyin')) renderPinyin();
  // NEW: Russian language support
  else if(hash.startsWith('#/cyrillic')) renderCyrillic();
  else if(hash.startsWith('#/screen')) renderScreen();
  else renderHome();
}
/* ---------- Cyrillic alphabet page (top-level) ---------- */
function renderCyrillic(){
  const cyrillicLetters = [
    { upper: 'А', lower: 'а', name: 'A' },
    { upper: 'Б', lower: 'б', name: 'Be' },
    { upper: 'В', lower: 'в', name: 'Ve' },
    { upper: 'Г', lower: 'г', name: 'Ge' },
    { upper: 'Д', lower: 'д', name: 'De' },
    { upper: 'Е', lower: 'е', name: 'Ye' },
    { upper: 'Ё', lower: 'ё', name: 'Yo' },
    { upper: 'Ж', lower: 'ж', name: 'Zhe' },
    { upper: 'З', lower: 'з', name: 'Ze' },
    { upper: 'И', lower: 'и', name: 'I' },
    { upper: 'Й', lower: 'й', name: 'Short I' },
    { upper: 'К', lower: 'к', name: 'Ka' },
    { upper: 'Л', lower: 'л', name: 'El' },
    { upper: 'М', lower: 'м', name: 'Em' },
    { upper: 'Н', lower: 'н', name: 'En' },
    { upper: 'О', lower: 'о', name: 'O' },
    { upper: 'П', lower: 'п', name: 'Pe' },
    { upper: 'Р', lower: 'р', name: 'Er' },
    { upper: 'С', lower: 'с', name: 'Es' },
    { upper: 'Т', lower: 'т', name: 'Te' },
    { upper: 'У', lower: 'у', name: 'U' },
    { upper: 'Ф', lower: 'ф', name: 'Ef' },
    { upper: 'Х', lower: 'х', name: 'Ha' },
    { upper: 'Ц', lower: 'ц', name: 'Tse' },
    { upper: 'Ч', lower: 'ч', name: 'Che' },
    { upper: 'Ш', lower: 'ш', name: 'Sha' },
    { upper: 'Щ', lower: 'щ', name: 'Shcha' },
    { upper: 'Ъ', lower: 'ъ', name: 'Hard sign' },
    { upper: 'Ы', lower: 'ы', name: 'Y' },
    { upper: 'Ь', lower: 'ь', name: 'Soft sign' },
    { upper: 'Э', lower: 'э', name: 'E' },
    { upper: 'Ю', lower: 'ю', name: 'Yu' },
    { upper: 'Я', lower: 'я', name: 'Ya' }
  ];

  main.innerHTML = `<div class="card"><div class="title">Cyrillic Alphabet</div><div class="subtitle">Click a letter to hear pronunciation</div><div style="margin-top:10px" class="cyrillic-grid" id="cyrillic-grid"></div></div>`;

  const grid = document.getElementById('cyrillic-grid');
  cyrillicLetters.forEach(letter => {
    const cell = document.createElement('div');
    cell.className = 'cyrillic-cell';
    cell.setAttribute('role', 'button');
    cell.setAttribute('tabindex', '0');
    cell.innerHTML = `<div class="cyrillic-upper">${letter.upper}</div><div class="cyrillic-lower">${letter.lower}</div><div class="cyrillic-name">${letter.name}</div>`;
    cell.addEventListener('click', () => Speech.speak(letter.upper, 'ru-RU', 0.95));
    cell.addEventListener('keypress', (e) => {
      if(e.key === 'Enter' || e.key === ' ') Speech.speak(letter.upper, 'ru-RU', 0.95);
    });
    grid.appendChild(cell);
  });
}
async function startApp(){
  initTheme();
  initNav();
  await loadData();
  createPersistentMusicPlayer();
  renderRoute();
}

startApp();