/* statistics.js
   Compute statistics from data and Storage and render some small visual elements.
   Provides renderStats(mainElement, englishData, chineseData)
*/

function renderStats(container, englishData, chineseData, russianData){
  // NEW: Russian language support
  russianData = russianData || [];
  // compute
  const enLearned = new Set(Storage.getLearned('english'));
  const cnLearned = new Set(Storage.getLearned('chinese'));
  const enFav = Storage.getFavorites('english').length;
  const cnFav = Storage.getFavorites('chinese').length;
  // NEW: Russian language support
  const totalWords = (englishData ? englishData.length : 0) + (chineseData ? chineseData.length : 0) + (russianData ? russianData.length : 0);  const learnedTotal = enLearned.size + cnLearned.size;
  const quiz = Storage.getQuizStats();
  const accuracy = quiz.attempts ? Math.round((quiz.correct / quiz.attempts) * 100) : 0;
  const streak = Storage.getStreak().current || 0;
  const daily = Storage.getDaily();

  container.innerHTML = `
    <div class="card">
      <div class="row" style="justify-content:space-between;align-items:center">
        <div>
          <div class="title">Statistics</div>
          <div class="subtitle">Overview of your learning</div>
        </div>
        <div class="badge">Streak ${streak} 🔥</div>
      </div>
    </div>

    <div class="card stat-grid">
      <div class="stat-card">
        <div class="title">${learnedTotal}</div>
        <div class="subtitle">Words learned</div>
      </div>
      <div class="stat-card">
        <div class="title">${enFav + cnFav}</div>
        <div class="subtitle">Favorite words</div>
      </div>
      <div class="stat-card">
        <div class="title">${accuracy}%</div>
        <div class="subtitle">Quiz accuracy</div>
      </div>
      <div class="stat-card">
        <div class="title">${daily.learnedToday || 0}/${daily.goal}</div>
        <div class="subtitle">Today's progress</div>
      </div>
    </div>

    <div class="card">
      <div class="title">Progress</div>
      <div class="subtitle">Overall completion</div>
      <div style="margin-top:12px">
        <div class="progress-bar"><i style="width:${Math.round((learnedTotal/Math.max(totalWords,1))*100)}%"></i></div>
      </div>
    </div>
  `;
}