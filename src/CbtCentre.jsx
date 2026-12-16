

import React, { useEffect, useState } from 'react';

export default function CBTTest({ supabase, user, isAdmin = false }) {
  const [exams, setExams] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [selectedExam, setSelectedExam] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [result, setResult] = useState(null);

  const [examForm, setExamForm] = useState({
    title: '',
    description: '',
    subject: '',
    duration_minutes: 30
  });

  const [questionForm, setQuestionForm] = useState({
    question: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_answer: 'A'
  });

  async function loadExams() {
    setLoading(true);

    const { data, error } = await supabase
      .from('cbt_exams')
      .select('*')
      .eq('published', true)
      .order('created_at', { ascending: false });

    if (error) alert(error.message);
    else setExams(data || []);

    setLoading(false);
  }

  useEffect(() => {
    if (supabase) loadExams();
  }, [supabase]);

  async function createExam(e) {
    e.preventDefault();

    if (!user?.id) {
      alert('Please sign in first.');
      return;
    }

    const { data, error } = await supabase
      .from('cbt_exams')
      .insert([{
        ...examForm,
        created_by: user.id,
        published: false
      }])
      .select()
      .single();

    if (error) {
      alert(error.message);
      return;
    }

    setSelectedExam(data);
    alert('Examination created successfully. Add questions below.');
  }

  async function addQuestion(e) {
    e.preventDefault();

    if (!selectedExam) {
      alert('Create or select an examination first.');
      return;
    }

    const { error } = await supabase
      .from('cbt_questions')
      .insert([{
        exam_id: selectedExam.id,
        ...questionForm
      }]);

    if (error) {
      alert(error.message);
      return;
    }

    setQuestionForm({
      question: '',
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      correct_answer: 'A'
    });

    alert('Question added successfully.');
  }

  async function publishExam() {
    if (!selectedExam) return;

    const { error } = await supabase
      .from('cbt_exams')
      .update({ published: true })
      .eq('id', selectedExam.id);

    if (error) {
      alert(error.message);
      return;
    }

    alert('Examination published successfully.');
    setSelectedExam(null);
    loadExams();
  }

  async function startExam(exam) {
    setLoading(true);

    const { data, error } = await supabase
      .from('cbt_questions')
      .select('*')
      .eq('exam_id', exam.id);

    setLoading(false);

    if (error) {
      alert(error.message);
      return;
    }

    if (!data || data.length === 0) {
      alert('No questions are available.');
      return;
    }

    setQuestions(data);
    setAnswers({});
    setResult(null);
    setSelectedExam(exam);
    setTimeLeft(exam.duration_minutes * 60);
  }

  useEffect(() => {
    if (!selectedExam || isAdmin || result || timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft(previous => {
        if (previous <= 1) {
          clearInterval(timer);
          return 0;
        }
        return previous - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [selectedExam, isAdmin, result, timeLeft]);

  useEffect(() => {
    if (selectedExam && !isAdmin && timeLeft === 0 && questions.length && !result) {
      submitExam();
    }
  }, [timeLeft]);

  async function submitExam() {
    if (!selectedExam || !user?.id || result) return;

    let score = 0;

    questions.forEach((q, index) => {
      if (
        String(answers[index] || '').toUpperCase() ===
        String(q.correct_answer || '').toUpperCase()
      ) {
        score++;
      }
    });

    const percentage = Math.round((score / questions.length) * 100);

    const { error } = await supabase
      .from('cbt_attempts')
      .insert([{
        exam_id: selectedExam.id,
        student_id: user.id,
        score: percentage,
        started_at: new Date(Date.now() - (
          selectedExam.duration_minutes * 60 - timeLeft
        ) * 1000).toISOString(),
        submitted_at: new Date().toISOString()
      }]);

    if (error) {
      alert('Could not save result: ' + error.message);
    }

    setResult({
      score,
      total: questions.length,
      percentage
    });
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${String(secs).padStart(2, '0')}`;
  }

  if (!supabase || !user) {
    return <p>Please sign in to access CBT.</p>;
  }

  return (
    <div style={{
      maxWidth: 850,
      margin: 'auto',
      padding: 20,
      fontFamily: 'Arial, sans-serif'
    }}>

      <h2>📝 Excellent Nurse CBT Centre</h2>

      {isAdmin && (
        <section>
          <h3>Create Examination</h3>

          <form onSubmit={createExam}>
            <input
              required
              placeholder="Examination title"
              value={examForm.title}
              onChange={e => setExamForm({
                ...examForm, title: e.target.value
              })}
            />

            <input
              placeholder="Subject"
              value={examForm.subject}
              onChange={e => setExamForm({
                ...examForm, subject: e.target.value
              })}
            />

            <textarea
              placeholder="Description"
              value={examForm.description}
              onChange={e => setExamForm({
                ...examForm, description: e.target.value
              })}
            />

            <label>Duration (minutes)</label>
            <input
              type="number"
              min="1"
              required
              value={examForm.duration_minutes}
              onChange={e => setExamForm({
                ...examForm,
                duration_minutes: Number(e.target.value)
              })}
            />

            <button type="submit">Create Examination</button>
          </form>

          {selectedExam && (
            <div>
              <h3>Add Questions: {selectedExam.title}</h3>

              <form onSubmit={addQuestion}>
                <textarea
                  required
                  placeholder="Enter question"
                  value={questionForm.question}
                  onChange={e => setQuestionForm({
                    ...questionForm, question: e.target.value
                  })}
                />

                {['a', 'b', 'c', 'd'].map(option => (
                  <input
                    key={option}
                    required
                    placeholder={`Option ${option.toUpperCase()}`}
                    value={questionForm[`option_${option}`]}
                    onChange={e => setQuestionForm({
                      ...questionForm,
                      [`option_${option}`]: e.target.value
                    })}
                  />
                ))}

                <label>Correct Answer</label>
                <select
                  value={questionForm.correct_answer}
                  onChange={e => setQuestionForm({
                    ...questionForm,
                    correct_answer: e.target.value
                  })}
                >
                  {['A', 'B', 'C', 'D'].map(option => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>

                <button type="submit">Add Question</button>
              </form>

              <button type="button" onClick={publishExam}>
                Publish Examination
              </button>
            </div>
          )}
        </section>
      )}

      <hr />

      {!selectedExam && (
        <section>
          <h3>Available Examinations</h3>

          {loading && <p>Loading examinations...</p>}

          {exams.map(exam => (
            <div key={exam.id} style={{
              border: '1px solid #ddd',
              padding: 15,
              marginBottom: 12,
              borderRadius: 8
            }}>
              <h3>{exam.title}</h3>
              <p>{exam.subject}</p>
              <p>{exam.description}</p>
              <p>Duration: {exam.duration_minutes} minutes</p>

              {!isAdmin && (
                <button onClick={() => startExam(exam)}>
                  Start Examination
                </button>
              )}
            </div>
          ))}

          {!exams.length && !loading && <p>No published examinations yet.</p>}
        </section>
      )}

      {selectedExam && !isAdmin && (
        <section>
          <h3>{selectedExam.title}</h3>

          <h3 style={{ color: timeLeft < 60 ? 'red' : 'green' }}>
            Time Remaining: {formatTime(timeLeft)}
          </h3>

          {result ? (
            <div>
              <h2>Examination Completed</h2>
              <h3>Score: {result.score}/{result.total}</h3>
              <h3>Percentage: {result.percentage}%</h3>
              <button onClick={() => {
                setSelectedExam(null);
                setResult(null);
                loadExams();
              }}>
                Back to Examinations
              </button>
            </div>
          ) : (
            <>
              {questions.map((q, index) => (
                <div key={q.id} style={{
                  padding: 15,
                  border: '1px solid #ddd',
                  marginBottom: 15,
                  borderRadius: 8
                }}>
                  <h4>{index + 1}. {q.question}</h4>

                  {['A', 'B', 'C', 'D'].map(option => (
                    <label key={option} style={{
                      display: 'block',
                      padding: 8
                    }}>
                      <input
                        type="radio"
                        name={`question-${index}`}
                        checked={answers[index] === option}
                        onChange={() => setAnswers({
                          ...answers,
                          [index]: option
                        })}
                      />
                      {' '}{option}. {q[`option_${option.toLowerCase()}`]}
                    </label>
                  ))}
                </div>
              ))}

              <button onClick={submitExam}>
                Submit Examination
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
