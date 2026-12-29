import { useEffect, useState, type FormEvent } from 'react';
import './DdayCounter.css';

type Exam = { name: string; date: string };
const storageKey = 'planner.exam';

function readExams(): Exam[] {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    // Older versions saved a single exam.
    return (Array.isArray(stored) ? stored : [stored]).filter(exam =>
      typeof exam?.name === 'string' && typeof exam.date === 'string'
      && Number.isFinite(Date.parse(exam.date)));
  } catch {
    return [];
  }
}

function calcDday(target: string, today: Date = new Date()): number {
  // 'YYYY-MM-DD'를 현지 시각 자정으로 해석한다.
  const [y, m, d] = target.split('-').map(Number);
  const targetDate = new Date(y, m - 1, d);
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((targetDate.getTime() - base.getTime()) / 86_400_000);
}

function formatDday(diff: number): string {
  if (diff === 0) return 'D-Day 🔥';
  return diff > 0 ? `D-${diff}` : `D+${-diff}`;
}

function DdayLabel({ days }: { days: number }) {
  const className = days < 0 ? 'past' : days <= 7 ? 'urgent' : '';
  return <strong className={className}>{formatDday(days)}</strong>;
}

function ExamForm({ item, today, onSave, onCancel }: {
  item?: Exam;
  today: Date;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onCancel?: () => void;
}) {
  const [examName, setExamName] = useState(item?.name ?? '정보처리기사 실기');
  const [examDate, setExamDate] = useState(item?.date ?? '');

  return (
    <>
      <form className="row" onSubmit={onSave}>
        <label>시험 이름
          <input name="name" placeholder="시험 이름" required pattern=".*\S.*" maxLength={40}
            value={examName} onChange={e => setExamName(e.target.value)} />
        </label>
        <label>시험 날짜
          <input name="date" type="date" required max="9999-12-31"
            value={examDate} onChange={e => setExamDate(e.target.value)} />
        </label>
        <div className="actions">
          {onCancel && <button type="button" className="quiet" onClick={onCancel}>취소</button>}
          <button type="submit">{item ? '저장' : '시험 등록'}</button>
        </div>
      </form>
      {examDate && (
        <p className="dday" role="status">
          {examName} <DdayLabel days={calcDday(examDate, today)} />
        </p>
      )}
    </>
  );
}

export default function DdayCounter() {
  const [exams, setExams] = useState(readExams);
  const [editor, setEditor] = useState<Exam | 'new' | null>(exams.length ? null : 'new');
  const [today, setToday] = useState(() => new Date());
  const [temporary, setTemporary] = useState(false);

  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      setToday(new Date());
      timer = window.setTimeout(refresh, Math.max(0, midnight.getTime() - Date.now()));
    }
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const ordered = [...exams].sort((a, b) => {
    const first = calcDday(a.date, today);
    const second = calcDday(b.date, today);
    if (first < 0 && second < 0) return second - first;
    if (first < 0) return 1;
    if (second < 0) return -1;
    return first - second;
  });
  const exam = ordered[0];

  function update(next: Exam[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
    setExams(next);
    setEditor(next.length ? null : 'new');
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = { name: String(form.get('name')).trim(), date: String(form.get('date')) };
    update(editor === 'new' ? [...exams, next] : exams.map(item => item === editor ? next : item));
  }

  function remove(item: Exam) {
    if (window.confirm(`${item.name} (${item.date}) 시험을 삭제할까요?`)) {
      update(exams.filter(entry => entry !== item));
    }
  }

  function renderForm(item?: Exam) {
    return <ExamForm item={item} today={today} onSave={save}
      onCancel={exams.length ? () => setEditor(null) : undefined} />;
  }

  return (
    <section className="exam card" aria-label="시험 D-Day">
      <div className="landscape">
        <div className="summary" aria-live="polite">
          <h2>{exam?.name ?? '⏰ 시험 D-Day'}</h2>
          {exam ? <DdayLabel days={calcDday(exam.date, today)} /> : <strong>D-?</strong>}
          {exam ? (
            <time dateTime={exam.date}>
              {new Date(exam.date).toLocaleDateString('ko-KR', {
                dateStyle: 'full', timeZone: 'UTC',
              })}
            </time>
          ) : <span>시험일을 설정해 보세요.</span>}
        </div>
      </div>
      {exams.length > 0 && (
        <div className="exam-footer">
          <b>내 시험 · {exams.length}개</b>
          {!editor && <button onClick={() => setEditor('new')}>+ 시험 추가</button>}
        </div>
      )}
      {editor === 'new' && renderForm()}
      {temporary && <p role="alert">저장할 수 없어 이번 화면에서만 유지됩니다.</p>}
      <ul className="exam-list">
        {ordered.map((item, index) => {
          const days = calcDday(item.date, today);
          return (
            <li key={index}>
              {editor === item ? renderForm(item) : (
                <div className="exam-row">
                  <DdayLabel days={days} />
                  <div>
                    <b>{item.name}</b>
                    <time dateTime={item.date}>{item.date}</time>
                  </div>
                  {!editor && (
                    <div className="actions">
                      <button className="quiet" onClick={() => setEditor(item)}>수정</button>
                      <button className="delete" onClick={() => remove(item)}>삭제</button>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
