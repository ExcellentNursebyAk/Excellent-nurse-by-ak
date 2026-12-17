
import React, { useEffect, useState } from 'react';

export default function CBTTest({ supabase, user, isAdmin = false }) {
  const [exams, setExams] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [selectedExam, setSelectedExam] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [result, setResult] = useState(null);

  const [examForm, setExamForm] = useState({
    title: '',
    description: '',
    subject: 'General Nursing',
    duration_minutes: 60
  });

  const [questionForm, setQuestionForm] = useState({
    question: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_answer: 'A',
    explanation: ''
  });

  const [draftQuestionCount, setDraftQuestionCount] = useState(0);

  const card = {
    background: '#ffffff',
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    padding: 18,
    marginBottom: 15
  };

  const button = {
    padding: '11px 18px',
    border: 0,
    borderRadius: 8,
    background: '#087f70',
    color: 'white',
    cursor: 'pointer',
    fontWeight: 'bold',
    margin: '5px'
  };

  const input = {
    width: '100%',
    boxSizing: 'border-box',
    padding: 12,
    margin: '7px 0',
    border: '1px solid #d1d5db',
    borderRadius: 7
  };

  async function loadExams() {
    setLoading(true);

    let query = supabase
      .from('cbt_exams')
      .select('*')
      .order('created_at', { ascending: false });

    if (!isAdmin) {
      query = query.eq('published', true);
    }

    const { data, error } = await query;

    if (error) {
      alert('Could not load examinations: ' + error.message);
    } else {
      setExams(data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    if (supabase && user?.id) {
      loadExams();
    }
  }, [supabase, user?.id, isAdmin]);

  async function createExam(e) {
    e.preventDefault();

    if (!user?.id || !isAdmin) return;

    setLoading(true);

    const { data, error } = await supabase
      .from('cbt_exams')
      .insert([{
        ...examForm,
        created_by: user.id,
        published: false
      }])
      .select()
      .single();

    setLoading(false);

    if (error) {
      alert(error.message);
      return;
    }

    setSelectedExam(data);
    setDraftQuestionCount(0);

    alert('Examination created. You can now add questions.');
    loadExams();
  }

  async function selectAdminExam(exam) {
    setSelectedExam(exam);

    const { count, error } = await supabase
      .from('cbt_questions')
      .select('*', { count: 'exact', head: true })
      .eq('exam_id', exam.id);

    if (error) {
      alert(error.message);
      return;
    }

    setDraftQuestionCount(count || 0);
  }

  async function addQuestion(e) {
    e.preventDefault();

    if (!selectedExam || !isAdmin) return;

    setLoading(true);

    const { data: question, error } = await supabase
      .from('cbt_questions')
      .insert([{
        exam_id: selectedExam.id,
        question: questionForm.question,
        option_a: questionForm.option_a,
        option_b: questionForm.option_b,
        option_c: questionForm.option_c,
        option_d: questionForm.option_d,
        explanation: questionForm.explanation
      }])
      .select('id')
      .single();

    if (error) {
      setLoading(false);
      alert('Question could not be saved: ' + error.message);
      return;
    }

    const { error: answerError } = await supabase
      .from('cbt_question_answers')
      .insert([{
        question_id: question.id,
        correct_answer: questionForm.correct_answer,
        explanation: questionForm.explanation
      }]);

    if (answerError) {
      await supabase
        .from('cbt_questions')
        .delete()
        .eq('id', question.id);

      setLoading(false);
      alert('Answer key could not be saved: ' + answerError.message);
      return;
    }

    setQuestionForm({
      question: '',
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      correct_answer: 'A',
      explanation: ''
    });

    setDraftQuestionCount(previous => previous + 1);
    setLoading(false);

    alert('Question and answer key saved successfully.');
  }

  async function publishExam() {
    if (!selectedExam || !isAdmin) return;

    setLoading(true);

    const { count, error: countError } = await supabase
      .from('cbt_question_answers')
      .select('*', { count: 'exact', head: true })
      .in(
        'question_id',
        (await supabase
          .from('cbt_questions')
          .select('id')
          .eq('exam_id', selectedExam.id)
        ).data?.map(q => q.id) || []
      );

    if (countError) {
      setLoading(false);
      alert(countError.message);
      return;
    }

    if (!count || count < 1 || count !== draftQuestionCount) {
      setLoading(false);
      alert('Some questions are missing their answer keys. Check before publishing.');
      return;
    }

    const { error } = await supabase
      .from('cbt_exams')
      .update({ published: true })
      .eq('id', selectedExam.id);

    setLoading(false);

    if (error) {
      alert('Publishing failed: ' + error.message);
      return;
    }

    alert('Examination published successfully!');

    setSelectedExam(null);
    loadExams();
  }

  async function startExam(exam) {
    setLoading(true);

    const { data, error } = await supabase
      .from('cbt_questions')
      .select(`
        id,
        question,
        option_a,
        option_b,
        option_c,
        option_d
      `)
      .eq('exam_id', exam.id);

    setLoading(false);

    if (error) {
      alert('Unable to load questions: ' + error.message);
      return;
    }

    if (!data?.length) {
      alert('No questions are available.');
      return;
    }

    setQuestions(data);
    setAnswers({});
    setCurrentQuestion(0);
    setResult(null);
    setSelectedExam(exam);
    setTimeLeft(exam.duration_minutes * 60);
  }

  async function submitExam() {
    if (!selectedExam || !user?.id || result || submitting) return;

    setSubmitting(true);

    const { data, error } = await supabase.rpc('submit_cbt_exam', {
      p_exam_id: selectedExam.id,
      p_answers: answers
    });

    setSubmitting(false);

    if (error) {
      alert('Submission failed: ' + error.message);
      return;
    }

    setResult({
      score: data.score,
      total: data.total_questions,
      percentage: data.percentage
    });
  }

  // Countdown timer
  useEffect(() => {
    if (!selectedExam || isAdmin || result || timeLeft <= 0) {
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft(previous => Math.max(0, previous - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [selectedExam, isAdmin, result]);

  // Automatic submission when time expires
  useEffect(() => {
    if (
      selectedExam &&
      !isAdmin &&
      timeLeft === 0 &&
      questions.length > 0 &&
      !result &&
      !submitting
    ) {
      submitExam();
    }
  }, [timeLeft, selectedExam, questions.length, result, submitting]);

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;

    return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function exitExam() {
    setSelectedExam(null);
    setQuestions([]);
    setAnswers({});
    setResult(null);
    setTimeLeft(0);
    setCurrentQuestion(0);
    loadExams();
  }

  if (!supabase || !user) {
    return <p>Please sign in to access the CBT Centre.</p>;
  }

  const answeredCount = Object.keys(answers).length;
  const current = questions[currentQuestion];

  return (
    <div style={{
      maxWidth: 850,
      margin: 'auto',
      padding: 16,
      fontFamily: 'Arial, sans-serif',
      color: '#1f2937'
    }}>

      <div style={{
        background: '#087f70',
        color: 'white',
        padding: 22,
        borderRadius: 12,
        marginBottom: 20
      }}>
        <h2>Excellent Nurse CBT Centre</h2>
        <p>Online Nursing Examination Platform</p>
      </div>

      {/* ADMIN DASHBOARD */}

      {isAdmin && (
        <section style={card}>
          <h3>Administrator Dashboard</h3>

          <h4>Create New Examination</h4>

          <form onSubmit={createExam}>
            <input
              style={input}
              required
              placeholder="Examination title"
              value={examForm.title}
              onChange={e => setExamForm({
                ...examForm,
                title: e.target.value
              })}
            />

            <input
              style={input}
              placeholder="Subject"
              value={examForm.subject}
              onChange={e => setExamForm({
                ...examForm,
                subject: e.target.value
              })}
            />

            <textarea
              style={input}
              placeholder="Examination description"
              value={examForm.description}
              onChange={e => setExamForm({
                ...examForm,
                description: e.target.value
              })}
            />

            <label>Duration in minutes</label>

            <input
              style={input}
              type="number"
              min="1"
              required
              value={examForm.duration_minutes}
              onChange={e => setExamForm({
                ...examForm,
                duration_minutes: Number(e.target.value)
              })}
            />

            <button style={button} disabled={loading}>
              Create Examination
            </button>
          </form>

          <hr />

          <h4>Manage Existing Examinations</h4>

          {exams.map(exam => (
            <div key={exam.id} style={{
              padding: 12,
              border: '1px solid #ddd',
              borderRadius: 8,
              marginBottom: 10
            }}>
              <strong>{exam.title}</strong>
              <p>{exam.subject}</p>
              <p>
                Status: {exam.published ? 'Published' : 'Draft'}
              </p>

              <button
                style={button}
                onClick={() => selectAdminExam(exam)}
              >
                Manage
              </button>
            </div>
          ))}

          {selectedExam && (
            <div style={{
              background: '#f0fdfa',
              padding: 15,
              borderRadius: 10,
              marginTop: 15
            }}>
              <h3>{selectedExam.title}</h3>

              <p>Questions: {draftQuestionCount}</p>

              {!selectedExam.published && (
                <>
                  <h4>Add New Question</h4>

                  <form onSubmit={addQuestion}>
                    <textarea
                      style={input}
                      required
                      placeholder="Enter question"
                      value={questionForm.question}
                      onChange={e => setQuestionForm({
                        ...questionForm,
                        question: e.target.value
                      })}
                    />

                    {['a', 'b', 'c', 'd'].map(option => (
                      <input
                        key={option}
                        style={input}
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
                      style={input}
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

                    <textarea
                      style={input}
                      placeholder="Explanation (optional)"
                      value={questionForm.explanation}
                      onChange={e => setQuestionForm({
                        ...questionForm,
                        explanation: e.target.value
                      })}
                    />

                    <button style={button} disabled={loading}>
                      Add Question
                    </button>
                  </form>

                  <button
                    style={button}
                    disabled={loading || draftQuestionCount === 0}
                    onClick={publishExam}
                  >
                    Publish Examination
                  </button>
                </>
              )}

              {selectedExam.published && (
                <p>This examination is already published.</p>
              )}

              <button
                style={{
                  ...button,
                  background: '#64748b'
                }}
                onClick={() => setSelectedExam(null)}
              >
                Close
              </button>
            </div>
          )}
        </section>
      )}

      {/* AVAILABLE EXAMINATIONS */}

      {!selectedExam && (
        <section>
          <h3>Available Examinations</h3>

          {loading && <p>Loading examinations...</p>}

          {!loading && exams.map(exam => (
            <div key={exam.id} style={card}>
              <h3>{exam.title}</h3>
              <p>{exam.subject}</p>
              <p>{exam.description}</p>
              <p>Duration: {exam.duration_minutes} minutes</p>

              {!isAdmin && (
                <button
                  style={button}
                  onClick={() => startExam(exam)}
                  disabled={loading}
                >
                  Start Examination
                </button>
              )}
            </div>
          ))}

          {!loading && exams.length === 0 && (
            <p>No published examinations available.</p>
          )}
        </section>
      )}

      {/* STUDENT EXAMINATION */}

      {selectedExam && !isAdmin && (
        <section style={card}>
          {!result ? (
            <>
              <h3>{selectedExam.title}</h3>

              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10
              }}>
                <strong>
                  Question {currentQuestion + 1} of {questions.length}
                </strong>

                <strong style={{
                  color: timeLeft < 60 ? '#dc2626' : '#087f70',
                  fontSize: 20
                }}>
                  {formatTime(timeLeft)}
                </strong>
              </div>

              <div style={{
                height: 8,
                background: '#e5e7eb',
                borderRadius: 10,
                margin: '15px 0'
              }}>
                <div style={{
                  height: '100%',
                  width: `${(answeredCount / questions.length) * 100}%`,
                  background: '#087f70',
                  borderRadius: 10
                }} />
              </div>

              {current && (
                <div>
                  <h3>{current.question}</h3>

                  {['A', 'B', 'C', 'D'].map(option => (
                    <label
                      key={option}
                      style={{
                        display: 'block',
                        padding: 14,
                        margin: '10px 0',
                        border: answers[current.id] === option
                          ? '2px solid #087f70'
                          : '1px solid #ddd',
                        borderRadius: 8,
                        cursor: 'pointer',
                        background: answers[current.id] === option
                          ? '#f0fdfa'
                          : 'white'
                      }}
                    >
                      <input
                        type="radio"
                        name={`question-${current.id}`}
                        checked={answers[current.id] === option}
                        onChange={() => setAnswers(previous => ({
                          ...previous,
                          [current.id]: option
                        }))}
                      />

                      {' '}{option}. {current[`option_${option.toLowerCase()}`]}
                    </label>
                  ))}
                </div>
              )}

              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                marginTop: 20
              }}>
                <button
                  style={{
                    ...button,
                    background: '#64748b'
                  }}
                  disabled={currentQuestion === 0}
                  onClick={() => setCurrentQuestion(previous => previous - 1)}
                >
                  Previous
                </button>

                {currentQuestion < questions.length - 1 ? (
                  <button
                    style={button}
                    onClick={() => setCurrentQuestion(previous => previous + 1)}
                  >
                    Next
                  </button>
                ) : (
                  <button
                    style={{
                      ...button,
                      background: '#15803d'
                    }}
                    disabled={submitting}
                    onClick={() => {
                      if (window.confirm('Are you sure you want to submit your examination?')) {
                        submitExam();
                      }
                    }}
                  >
                    {submitting ? 'Submitting...' : 'Submit Examination'}
                  </button>
                )}
              </div>

              <hr />

              <p>
                Answered: {answeredCount} / {questions.length}
              </p>

              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 7
              }}>
                {questions.map((q, index) => (
                  <button
                    key={q.id}
                    onClick={() => setCurrentQuestion(index)}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 7,
                      border: currentQuestion === index
                        ? '2px solid #111827'
                        : '1px solid #ddd',
                      background: answers[q.id] ? '#a7f3d0' : '#f3f4f6',
                      color: '#111827',
                      cursor: 'pointer'
                    }}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: 20 }}>
              <h2>Examination Completed!</h2>

              <h1 style={{ color: '#087f70', fontSize: 42 }}>
                {result.percentage}%
              </h1>

              <h3>
                Score: {result.score} / {result.total}
              </h3>

              <h3>
                {result.percentage >= 50 ? 'PASS' : 'FAIL'}
              </h3>

              <p>Your examination result has been saved.</p>

              <button style={button} onClick={exitExam}>
                Back to Examinations
              </button>
            </div>
          )}
        </section>
      )}

      <p style={{
        textAlign: 'center',
        color: '#64748b',
        marginTop: 30,
        fontSize: 13
      }}>
        © Excellent Nurse by AK | Nursing Education and CBT Centre
      </p>
    </div>
  );
}
