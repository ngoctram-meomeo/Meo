/* quiz.js
   Simple multiple-choice quiz engine.
   createQuiz(items, options) -> returns controller with next(), select(optionIndex), restart()
   Each item should provide question text and choices array and answer index.
*/

function createQuiz(items = [], opts = {}){
  const pool = items.slice();
  const state = {
    questions: [],
    index: 0,
    score: 0,
    finished: false
  };

  function shuffleArray(a){
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }

  function buildQuestions(count = Math.min(10, pool.length)){
    const q = pool.slice();
    shuffleArray(q);
    const selected = q.slice(0,count);
    // map items to {question, choices, answer}
const out = selected.map(item => {
  // If item already has pre-built multiple-choice structure, use it
  if(item.choices && typeof item.answerIndex === 'number'){
    return {question:item.question, choices:item.choices, answerIndex:item.answerIndex, meta:item};
  }
  
  // Otherwise, dynamically build choices from pool
  // Expected item structure: { prompt, correct, word, hanzi, ... }
  // (typically: {prompt: word, correct: meaning, ...})
  const correctAnswer = item.correct || item.meaning || '';
  const choices = [ correctAnswer ];
  
  // Pick 3 distractors from the pool
  const others = pool.filter(o => o !== item);
  shuffleArray(others);
  
  for(let i=0; i<3 && i<others.length; i++) {
    const distractor = others[i].correct || others[i].meaning || others[i].word || others[i].hanzi || '';
    if(distractor && !choices.includes(distractor)) {
      choices.push(distractor);
    }
  }
  
  // Ensure at least 4 choices
  if(choices.length < 4) {
    console.warn('Quiz: fewer than 4 unique choices generated for item', item);
  }
  
  shuffleArray(choices);
  const answerIndex = choices.indexOf(correctAnswer);
  
  const question = item.prompt || item.word || item.hanzi || '?';
  return {question, choices, answerIndex, meta:item};
});
    return out;
  }

  function start(n = 10){
    state.questions = buildQuestions(n);
    state.index = 0;
    state.score = 0;
    state.finished = false;
  }

  function current(){
    return state.questions[state.index];
  }

  function answer(i){
    if(state.finished) return null;
    const q = current();
    const isCorrect = (i === q.answerIndex);
    if(isCorrect) state.score++;
    state.index++;
    if(state.index >= state.questions.length) state.finished = true;
    return {correct: isCorrect, currentIndex: state.index-1, finished: state.finished};
  }

  function restart(){
    start(state.questions.length || 10);
  }

  // initialize
  start(opts.count || 10);

  return {
    current,
    answer,
    restart,
    state,
    start
  };
}