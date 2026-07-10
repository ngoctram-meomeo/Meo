/* js/music-player.js
   Study Music Player with YouTube Iframe API integration (COMPLETE REWRITE - ALL BUGS FIXED)
   - Vinyl record animation
   - Playlist management
   - LocalStorage persistence
   - Robust error handling and API readiness checks
   - Fixed: Skip crashes, restart issue, vinyl image mismatch
*/

const MusicPlayer = (function(){
  // Playlist of popular lofi/study music videos
  const DEFAULT_PLAYLIST = [
    "SYfrSGy9kA8", // Tame Impala, JENNIE - Dracula (JENNIE Remix)
    "ASBf_CgWWhw", // Such a Wh0r3 - JVLA
    "1mCu69lAVoQ", // Lost Soul Down x Floki
    "ozokUjwzE00", // Doja Cat - So High
    "CvA0lulJSXw", // Runway Walk (Bonus) (feat. Brevi)
    "VI5RzfZ6WLQ", // Nikko Culture - Let Me (Original Mix)
    "ng_4Ndgs4l8", // Nikko Culture - Let Me (Original Mix)
    "SUrIa9Ystso",   // Paradise
    "7QQ4ZrLY_JU",   // Paradise
    "SUrIa9Ystso",   // Paradise
    "EXVFzNQglYA"   // Paradise
  ];

  let player = null;
  let isInitialized = false;
  let currentIndex = 0;
  let playlist = [];
  let isPlaying = false;
  let isShuffle = false;
  let repeatMode = 0; // 0: no repeat, 1: repeat all, 2: repeat one

  const state = {
    volume: 50,
    currentTime: 0,
    duration: 0,
    lastPlayedIndex: 0
  };

  // ===== STATE MANAGEMENT =====
  function loadState(){
    const saved = localStorage.getItem('llapp_music_state');
    if(saved){
      try{
        const data = JSON.parse(saved);
        state.volume = data.volume || 50;
        state.lastPlayedIndex = data.lastPlayedIndex || 0;
        isShuffle = data.shuffle || false;
        repeatMode = data.repeat || 0;
        console.log('Music state loaded:', data);
      }catch(e){
        console.warn('Music state load failed', e);
      }
    }
  }

  function saveState(){
    try{
      const stateData = {
        volume: state.volume,
        lastPlayedIndex: currentIndex,
        shuffle: isShuffle,
        repeat: repeatMode,
        timestamp: new Date().toISOString()
      };
      localStorage.setItem('llapp_music_state', JSON.stringify(stateData));
      console.log('Music state saved:', stateData);
    }catch(e){
      console.warn('Music state save failed', e);
    }
  }

  // ===== YOUTUBE API INITIALIZATION =====
  window.onYouTubeIframeAPIReady = function(){
    isInitialized = true;
    console.log('YouTube API ready');
  };

  function init(containerId){
    if(!containerId) {
      console.error('Container ID required');
      return;
    }
    
    console.log('MusicPlayer.init() called with container:', containerId);
    
    loadState();
    playlist = DEFAULT_PLAYLIST.slice();
    currentIndex = state.lastPlayedIndex % playlist.length;
    
    console.log('Playlist initialized:', playlist);
    console.log('Starting at index:', currentIndex, 'Video ID:', playlist[currentIndex]);

    const container = document.getElementById(containerId);
    if(!container) {
      console.error('Container not found:', containerId);
      return;
    }

    // Create hidden YouTube player div
    const playerDiv = document.createElement('div');
    playerDiv.id = 'youtube-player';
    playerDiv.style.display = 'none';
    container.appendChild(playerDiv);

    // Wait for YouTube API to load
    let apiCheckCount = 0;
    const checkAPI = setInterval(() => {
      if(typeof YT !== 'undefined' && YT.Player){
        clearInterval(checkAPI);
        console.log('YouTube API loaded, creating player');
        createYouTubePlayer();
      }
      apiCheckCount++;
      if(apiCheckCount > 100){
        clearInterval(checkAPI);
        console.error('YouTube API failed to load within timeout (10 seconds)');
      }
    }, 100);

    // Fallback timeout
    setTimeout(() => clearInterval(checkAPI), 15000);
  }

  // ===== PLAYER CREATION =====
  function createYouTubePlayer(){
    if(player) {
      console.warn('Player already exists');
      return;
    }
    
    if(typeof YT === 'undefined' || !YT.Player){
      console.error('YouTube API not ready');
      return;
    }
    
    try{
      const videoId = playlist[currentIndex] || DEFAULT_PLAYLIST[0];
      console.log('Creating YouTube player with video:', videoId);
      
      player = new YT.Player('youtube-player', {
        height: '0',
        width: '0',
        videoId: videoId,
        events: {
          'onReady': onPlayerReady,
          'onStateChange': onPlayerStateChange,
          'onError': onPlayerError
        },
        playerVars: {
          'autoplay': 0,
          'controls': 0,
          'modestbranding': 1,
          'rel': 0,
          'showinfo': 0
        }
      });
      console.log('YouTube player created successfully');
    }catch(e){
      console.error('Failed to create YouTube player:', e);
    }
  }

  // ===== PLAYER EVENT HANDLERS =====
  function onPlayerError(event){
    console.error('YouTube Player Error Code:', event.data);
    // Error codes: 2=invalid param, 5=HTML5 error, 100=not found, 101/150=not allowed
    if(event.data === 100 || event.data === 101 || event.data === 150){
      console.warn('Video not available, skipping to next track');
      next();
    }
  }

  function onPlayerReady(event){
    console.log('Player ready event fired');
    try{
      player.setVolume(state.volume);
      console.log('Volume set to:', state.volume);
      updateVinyl();
      updatePlaylist();
      updatePlayButton();
      updateShuffleButton();
      updateRepeatButton();
    }catch(e){
      console.error('Error in onPlayerReady:', e);
    }
  }

  function onPlayerStateChange(event){
    const stateNames = ['UNSTARTED', 'ENDED', 'PLAYING', 'PAUSED', 'BUFFERING', 'CUED'];
    const stateName = stateNames[event.data] || 'UNKNOWN';
    console.log('Player state changed to:', stateName, '(code:', event.data + ')');
    
    try{
      const state_val = event.data;
      if(state_val === YT.PlayerState.PLAYING){
        console.log('Video is now PLAYING');
        isPlaying = true;
        rotateVinyl();
        updatePlayButton();
      }else if(state_val === YT.PlayerState.PAUSED){
        console.log('Video is now PAUSED');
        isPlaying = false;
        stopVinylRotation();
        updatePlayButton();
      }else if(state_val === YT.PlayerState.ENDED){
        console.log('Video ENDED');
        handleSongEnd();
      }
      updateProgressBar();
    }catch(e){
      console.error('Error in onPlayerStateChange:', e);
    }
  }

  // ===== PLAYBACK CONTROL =====
  function play(){
    if(!player) {
      console.warn('Player not initialized, cannot play');
      return;
    }
    try{
      if(typeof player.playVideo === 'function') {
        console.log('Playing video');
        player.playVideo();
      }
    }catch(e){
      console.error('Error playing video:', e);
    }
  }

  function pause(){
    if(!player) {
      console.warn('Player not initialized, cannot pause');
      return;
    }
    try{
      if(typeof player.pauseVideo === 'function') {
        console.log('Pausing video');
        player.pauseVideo();
      }
    }catch(e){
      console.error('Error pausing video:', e);
    }
  }

  function togglePlayPause(){
    if(!player) {
      console.warn('Player not initialized');
      return;
    }
    console.log('Toggle play/pause. Current state:', isPlaying ? 'PLAYING' : 'PAUSED');
    if(isPlaying) pause();
    else play();
  }

  // ===== NAVIGATION - FIXED VERSION =====
  function next(){
    console.log('=== NEXT BUTTON PRESSED ===');
    console.log('Current index BEFORE:', currentIndex);
    console.log('Current video ID BEFORE:', playlist[currentIndex]);
    
    // Calculate the NEXT index (do NOT modify currentIndex here)
    let nextIndex;
    if(isShuffle){
      nextIndex = Math.floor(Math.random() * playlist.length);
      console.log('Shuffle mode: random index selected:', nextIndex);
    }else{
      nextIndex = (currentIndex + 1) % playlist.length;
      console.log('Sequential mode: next index is:', nextIndex);
    }
    
    console.log('Next video ID will be:', playlist[nextIndex]);
    
    // Load the song at nextIndex (loadSong will update currentIndex)
    loadSong(nextIndex);
    play();
  }

  function prev(){
    console.log('=== PREVIOUS BUTTON PRESSED ===');
    console.log('Current index BEFORE:', currentIndex);
    console.log('Current video ID BEFORE:', playlist[currentIndex]);
    
    // Calculate the PREVIOUS index (do NOT modify currentIndex here)
    let prevIndex = (currentIndex - 1 + playlist.length) % playlist.length;
    console.log('Previous index will be:', prevIndex);
    console.log('Previous video ID will be:', playlist[prevIndex]);
    
    // Load the song at prevIndex (loadSong will update currentIndex)
    loadSong(prevIndex);
    play();
  }

  function handleSongEnd(){
    console.log('=== SONG ENDED ===');
    console.log('Repeat mode:', repeatMode);
    
    if(repeatMode === 2){
      // Repeat one song - restart from beginning
      console.log('Repeat one: restarting current song');
      if(player && typeof player.seekTo === 'function'){
        player.seekTo(0);
      }
      play();
    }else{
      // No repeat or repeat all - go to next song
      console.log('Moving to next song');
      next();
    }
  }

  // ===== SONG LOADING - FIXED VERSION =====
  function loadSong(newIndex){
    console.log('=== LOAD SONG ===');
    console.log('Loading song at index:', newIndex);
    
    if(!player) {
      console.warn('Cannot load song: player not initialized');
      return;
    }
    
    if(newIndex < 0 || newIndex >= playlist.length) {
      console.warn('Cannot load song: invalid index', newIndex);
      return;
    }
    
    if(!playlist[newIndex]) {
      console.warn('Cannot load song: no video ID at index', newIndex);
      return;
    }
    
    try{
      // STEP 1: Update currentIndex FIRST
      currentIndex = newIndex;
      console.log('Current index updated to:', currentIndex);
      
      // STEP 2: Get the video ID
      const videoId = playlist[currentIndex];
      console.log('Video ID:', videoId);
      
      // STEP 3: Load video in player
      if(typeof player.loadVideoById === 'function'){
        console.log('Calling loadVideoById with:', videoId);
        player.loadVideoById(videoId);
      }else{
        console.warn('player.loadVideoById is not a function');
      }
      
      // STEP 4: Update ALL UI elements
      updateVinyl();      // Update vinyl image
      updatePlaylist();   // Highlight current song in playlist
      updatePlayButton(); // Update play/pause button
      saveState();        // Save to localStorage
      
      console.log('Song loaded successfully. Index:', currentIndex, 'Video:', videoId);
    }catch(e){
      console.error('Error loading song:', e);
    }
  }

  // ===== PLAYBACK OPTIONS =====
  function toggleShuffle(){
    isShuffle = !isShuffle;
    console.log('Shuffle toggled:', isShuffle);
    saveState();
    updateShuffleButton();
  }

  function cycleRepeat(){
    repeatMode = (repeatMode + 1) % 3;
    console.log('Repeat mode changed to:', repeatMode);
    saveState();
    updateRepeatButton();
  }

  function setVolume(vol){
    state.volume = Math.max(0, Math.min(100, Number(vol) || 50));
    console.log('Volume set to:', state.volume);
    if(player && typeof player.setVolume === 'function'){
      try{
        player.setVolume(state.volume);
      }catch(e){
        console.error('Error setting volume:', e);
      }
    }
    saveState();
  }

  function seek(percent){
    if(!player || !state.duration) {
      console.warn('Cannot seek: player not ready or no duration');
      return;
    }
    try{
      const seekTime = (percent / 100) * state.duration;
      console.log('Seeking to:', seekTime, 'seconds (', percent, '% of', state.duration, ')');
      if(typeof player.seekTo === 'function'){
        player.seekTo(seekTime);
      }
    }catch(e){
      console.error('Error seeking:', e);
    }
  }

  // ===== VINYL ANIMATION =====
  let vinylInterval = null;
  let vinylDegrees = 0;

  function rotateVinyl(){
    if(vinylInterval) {
      console.debug('Vinyl already rotating');
      return;
    }
    
    console.log('Starting vinyl rotation');
    vinylInterval = setInterval(() => {
      vinylDegrees = (vinylDegrees + 2) % 360;
      const vinyl = document.getElementById('music-vinyl');
      if(vinyl) {
        vinyl.style.transform = 'rotate(' + vinylDegrees + 'deg)';
      }
    }, 50);
  }

  function stopVinylRotation(){
    if(vinylInterval){
      console.log('Stopping vinyl rotation');
      clearInterval(vinylInterval);
      vinylInterval = null;
    }
  }

  // ===== UI UPDATES =====
  function updateVinyl(){
    console.log('=== UPDATE VINYL IMAGE ===');
    
    const vinyl = document.getElementById('music-vinyl');
    if(!vinyl) {
      console.warn('Vinyl element not found in DOM');
      return;
    }
    
    const videoId = playlist[currentIndex];
    if(!videoId){
      console.warn('No video ID available. Current index:', currentIndex, 'Playlist length:', playlist.length);
      return;
    }
    
    console.log('Updating vinyl with video ID:', videoId);
    
    // Use high-quality thumbnail
    const thumbnailUrl = 'https://img.youtube.com/vi/' + videoId + '/maxresdefault.jpg';
    console.log('Thumbnail URL:', thumbnailUrl);
    
    vinyl.style.backgroundImage = 'url("' + thumbnailUrl + '")';
    vinyl.style.backgroundSize = 'cover';
    vinyl.style.backgroundPosition = 'center';
    vinyl.style.backgroundRepeat = 'no-repeat';
    
    console.log('Vinyl image updated');
  }

  function updatePlayButton(){
    const btn = document.getElementById('music-play-btn');
    if(btn){
      btn.textContent = isPlaying ? '⏸' : '▶';
      btn.title = isPlaying ? 'Pause' : 'Play';
      console.log('Play button updated:', isPlaying ? 'PAUSE' : 'PLAY');
    }
  }

  function updateProgressBar(){
    if(!player) {
      return;
    }
    
    try{
      let current = 0;
      let duration = 0;
      
      if(typeof player.getCurrentTime === 'function'){
        current = player.getCurrentTime() || 0;
      }
      
      if(typeof player.getDuration === 'function'){
        duration = player.getDuration() || 0;
      }
      
      state.currentTime = current;
      state.duration = duration;

      const progress = document.getElementById('music-progress');
      const time = document.getElementById('music-time');
      
      if(progress){
        const percent = duration > 0 ? (current / duration) * 100 : 0;
        progress.value = Math.min(100, Math.max(0, percent));
      }
      
      if(time){
        time.textContent = formatTime(current) + ' / ' + formatTime(duration);
      }
    }catch(e){
      console.debug('Error updating progress bar:', e);
    }
  }

  function updatePlaylist(){
    const list = document.getElementById('music-playlist');
    if(!list) {
      console.warn('Playlist element not found');
      return;
    }
    
    console.log('Updating playlist display. Current index:', currentIndex);
    
    list.innerHTML = '';
    playlist.forEach((videoId, idx) => {
      const item = document.createElement('div');
      const isActive = idx === currentIndex;
      item.className = 'music-playlist-item' + (isActive ? ' active' : '');
      item.textContent = (idx + 1) + '. Track ' + (idx + 1);
      item.style.cursor = 'pointer';
      item.style.padding = '6px 8px';
      item.style.marginBottom = '3px';
      item.style.borderRadius = '6px';
      item.style.transition = 'all 150ms ease';
      
      if(isActive){
        item.style.backgroundColor = 'rgba(78,141,186,0.3)';
        item.style.fontWeight = '600';
      }
      
      // Click handler for playlist items
      item.addEventListener('click', () => {
        console.log('Playlist item clicked:', idx);
        loadSong(idx);
        play();
      });
      
      list.appendChild(item);
    });
  }

  function updateShuffleButton(){
    const btn = document.getElementById('music-shuffle-btn');
    if(btn) {
      btn.classList.toggle('active', isShuffle);
      btn.title = isShuffle ? 'Shuffle: ON' : 'Shuffle: OFF';
      console.log('Shuffle button updated:', isShuffle ? 'ON' : 'OFF');
    }
  }

  function updateRepeatButton(){
    const btn = document.getElementById('music-repeat-btn');
    if(btn){
      btn.classList.toggle('active', repeatMode > 0);
      
      const modes = ['🔁', '🔁', '🔂'];
      const titles = ['No Repeat', 'Repeat All', 'Repeat One'];
      
      btn.textContent = modes[repeatMode];
      btn.title = titles[repeatMode];
      
      console.log('Repeat button updated:', titles[repeatMode]);
    }
  }

  function formatTime(seconds){
    if(!seconds || seconds < 0 || !isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function startProgressPolling(){
    console.log('Starting progress polling');
    setInterval(() => {
      try{
        updateProgressBar();
      }catch(e){
        console.debug('Progress polling error:', e);
      }
    }, 500);
  }

  // ===== PUBLIC API =====
  return {
    init: init,
    play: play,
    pause: pause,
    togglePlayPause: togglePlayPause,
    next: next,
    prev: prev,
    toggleShuffle: toggleShuffle,
    cycleRepeat: cycleRepeat,
    setVolume: setVolume,
    seek: seek,
    loadSong: loadSong,
    getPlaylist: function() { return playlist; },
    getCurrentIndex: function() { return currentIndex; },
    getState: function() { 
      return { 
        isPlaying: isPlaying, 
        isShuffle: isShuffle, 
        repeatMode: repeatMode, 
        volume: state.volume,
        currentIndex: currentIndex,
        videoId: playlist[currentIndex]
      }; 
    },
    startProgressPolling: startProgressPolling,
    getPlayer: function() { return player; },
    isPlayerReady: function() { return player !== null && typeof player.playVideo === 'function'; }
  };
})();