import { useId, useRef, useState } from "react";
import { Check, ClipboardCopy, Download, ListChecks, X } from "lucide-react";
import ConfirmationModal from "@/components/ui/ConfirmationModal.jsx";
import { QUIZ_LIMITS } from "./quiz-rules.js";
import { AI_LANGUAGES, MAX_PASTE_LENGTH, aiInstructions, copyToClipboard, parseQuizInput, quizTemplateCsv } from "./quiz-import.js";

const letter = index => String.fromCharCode(65 + index);
const MAX_PREVIEW = QUIZ_LIMITS.questions * 2;
const SAMPLE = "1. Which letter is pronounced from the throat?\nA) Ha *\nB) Ba\nC) Mim\nExplanation: Ha is one of the throat letters.\n\n2. Natural madd is held for two counts.\nAnswer: True";

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([quizTemplateCsv()], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: "darslearn-quiz-template.csv" });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Adds many questions at once from pasted text or spreadsheet cells. Questions are read and
 * checked in the browser, then added to the editor; nothing is saved until the instructor
 * reviews them and saves the quiz.
 */
export default function QuizImport({ existingCount, disabled, onAdd, onClose }) {
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState(null);
  const [excluded, setExcluded] = useState(() => new Set());
  const [mode, setMode] = useState("append");
  const [reviewed, setReviewed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [ai, setAi] = useState({ topic: "", count: 10, language: AI_LANGUAGES[0] });
  const [copyState, setCopyState] = useState("");
  const [fallback, setFallback] = useState("");
  const summaryRef = useRef(null);
  const addRef = useRef(null);
  const ids = { region: useId(), paste: useId(), help: useId(), topic: useId(), count: useId(), language: useId(), mode: useId() };

  const items = parsed?.items || [];
  const tooMany = items.length > MAX_PREVIEW;
  const ready = items.filter(item => !item.problems.length);
  const selected = items.filter((item, index) => !item.problems.length && !excluded.has(index));
  const capacity = mode === "replace" ? QUIZ_LIMITS.questions : QUIZ_LIMITS.questions - existingCount;
  const overCapacity = selected.length > capacity;
  const canAdd = !disabled && !tooMany && selected.length > 0 && !overCapacity && reviewed;

  function check() {
    const result = parseQuizInput(text);
    setParsed(result); setExcluded(new Set()); setReviewed(false);
    requestAnimationFrame(() => summaryRef.current?.focus());
  }
  function edit(value) { setText(value); setParsed(null); setReviewed(false); }
  function toggle(index) { setExcluded(previous => { const next = new Set(previous); if (next.has(index)) next.delete(index); else next.add(index); return next; }); }
  async function copyInstructions() {
    const instructions = aiInstructions(ai);
    setFallback("");
    try { await copyToClipboard(instructions); setCopyState("AI instructions copied. Paste them into your AI assistant."); }
    catch { setFallback(instructions); setCopyState("Your browser blocked copying. Select the instructions below and copy them."); }
  }
  function add() {
    if (!canAdd) return;
    if (mode === "replace" && existingCount > 0) { setConfirming(true); return; }
    onAdd(selected.map(item => item.question), mode);
  }

  return <section id={ids.region} className="qz-import" aria-label="Add questions in bulk">
    <div className="qz-import-head">
      <div>
        <h4>Add questions in bulk</h4>
        <p className="cw-field-hint">Paste questions you wrote, got from an AI assistant, or copied from a spreadsheet. You review everything before it is added, and nothing is saved until you save the quiz.</p>
      </div>
      <button type="button" className="cw-button cw-button-compact" onClick={onClose}><X size={15} aria-hidden="true" />Close</button>
    </div>

    <details className="qz-import-help">
      <summary>Get questions from your AI assistant</summary>
      <div className="qz-import-help-body">
        <p className="cw-field-hint">Describe the topic and copy the instructions into Claude, ChatGPT, Gemini or any AI assistant you use. Then paste its answer below. DarsLearn does not send anything to an AI service.</p>
        <div className="qz-import-ai">
          <label htmlFor={ids.topic}>Topic</label>
          <input id={ids.topic} dir="auto" maxLength={200} value={ai.topic} placeholder="For example: Makharij of the throat letters" onChange={event => setAi({ ...ai, topic: event.target.value })} />
          <label htmlFor={ids.count}>Questions</label>
          <input id={ids.count} type="number" inputMode="numeric" min={1} max={QUIZ_LIMITS.questions} value={ai.count} onChange={event => setAi({ ...ai, count: event.target.value })} />
          <label htmlFor={ids.language}>Language</label>
          <select id={ids.language} value={ai.language} onChange={event => setAi({ ...ai, language: event.target.value })}>{AI_LANGUAGES.map(language => <option key={language}>{language}</option>)}</select>
          <button type="button" className="cw-button cw-button-compact qz-import-ai-copy" disabled={ai.topic.trim().length < 3} onClick={copyInstructions}><ClipboardCopy size={15} aria-hidden="true" />Copy AI instructions</button>
        </div>
        <p className="qz-import-warning">AI can be wrong, especially about Quran text and tajweed rules. Check every question and answer before adding it.</p>
      </div>
    </details>
    <details className="qz-import-help">
      <summary>Use a spreadsheet</summary>
      <div className="qz-import-help-body">
        <p className="cw-field-hint">Download the template and open it in Excel or Google Sheets. Write one question per row, with the correct answer as a letter (or TRUE or FALSE for true/false questions). Then select the filled cells, including the headings, copy them and paste them below.</p>
        <button type="button" className="cw-button cw-button-compact" onClick={downloadTemplate}><Download size={15} aria-hidden="true" />Download template</button>
      </div>
    </details>
    {copyState && <p className="cw-notice" role="status">{copyState}</p>}
    {fallback && <textarea className="qz-import-fallback" aria-label="AI instructions" readOnly rows={8} value={fallback} onFocus={event => event.target.select()} />}

    <label className="qz-import-paste" htmlFor={ids.paste}>Paste questions</label>
    <textarea id={ids.paste} className="qz-import-text" dir="auto" rows={8} maxLength={MAX_PASTE_LENGTH} aria-describedby={ids.help} value={text} disabled={disabled} placeholder={SAMPLE} onChange={event => edit(event.target.value)} />
    <p id={ids.help} className="cw-field-hint">Number each question. Mark the correct option with <code>*</code> at the end of its line, or add a line such as <code>Answer: B</code>. Add <code>Explanation:</code> to show learners why, once the answer is revealed.</p>
    <button type="button" className="cw-button cw-primary qz-import-check" disabled={disabled || !text.trim()} onClick={check}><ListChecks size={15} aria-hidden="true" />Check questions</button>

    {parsed && <div className="qz-import-review">
      <p ref={summaryRef} tabIndex={-1} role="status" className="qz-import-summary">
        {!items.length ? "No questions found. Check the format and try again."
          : tooMany ? `Found ${items.length} questions. A quiz holds up to ${QUIZ_LIMITS.questions}, so paste fewer at a time.`
            : `${ready.length} of ${items.length} ${items.length === 1 ? "question is" : "questions are"} ready${items.length > ready.length ? `, ${items.length - ready.length} need changes` : ""}.`}
      </p>
      {items.length > ready.length && !tooMany && <p className="cw-field-hint">Fix these in the text above and check again, or they will be skipped.</p>}
      {parsed.ignored.length > 0 && <div className="qz-import-ignored">
        <p>{parsed.ignored.length === 1 ? "This line is not part of any question and will be ignored:" : `These ${parsed.ignored.length} lines are not part of any question and will be ignored:`}</p>
        <ul>{parsed.ignored.slice(0, 5).map((line, index) => <li key={index} dir="auto">{line.slice(0, 200)}</li>)}</ul>
      </div>}
      {!tooMany && items.length > 0 && <>
        <ol className="qz-import-list">{items.map((item, index) => {
          const { question, problems } = item;
          return <li key={index} data-state={problems.length ? "invalid" : "ready"}>
            <div className="qz-import-item-head">
              {problems.length
                ? <span className="qz-import-flag">Question {index + 1} needs changes</span>
                : <label className="qz-import-include"><input type="checkbox" checked={!excluded.has(index)} onChange={() => toggle(index)} />Add question {index + 1}</label>}
            </div>
            <p className="qz-import-prompt" dir="auto">{question.prompt || "No question text"}</p>
            {question.options.length > 0 && <ul className="qz-import-options">{question.options.map((option, optionIndex) => {
              const correct = optionIndex === question.correctOption;
              return <li key={optionIndex} data-correct={correct || undefined}>
                <span className="qz-letter" aria-hidden="true">{correct ? <Check size={13} strokeWidth={3} /> : letter(optionIndex)}</span>
                <span dir="auto">{option}</span>
                {correct && <span className="sr-only"> (correct answer)</span>}
              </li>;
            })}</ul>}
            {question.explanation && <div className="qz-import-explanation"><strong>Explanation</strong><p dir="auto">{question.explanation}</p></div>}
            {problems.length > 0 && <ul className="qz-import-problems">{problems.map((problem, problemIndex) => <li key={problemIndex}>{problem.message}</li>)}</ul>}
          </li>;
        })}</ol>

        {existingCount > 0 && <fieldset className="qz-import-mode">
          <legend>This quiz already has {existingCount} {existingCount === 1 ? "question" : "questions"}</legend>
          <label><input type="radio" name={ids.mode} checked={mode === "append"} onChange={() => setMode("append")} />Add after the existing questions</label>
          <label><input type="radio" name={ids.mode} checked={mode === "replace"} onChange={() => setMode("replace")} />Replace the existing questions</label>
        </fieldset>}
        {overCapacity && <p className="cw-error" role="alert">{capacity > 0 ? `Only ${capacity} more ${capacity === 1 ? "question fits" : "questions fit"} in this quiz (up to ${QUIZ_LIMITS.questions}). Untick some questions or replace the existing ones.` : `This quiz already has ${QUIZ_LIMITS.questions} questions. Replace the existing ones or remove some first.`}</p>}
        {selected.length > 0 && <label className="qz-import-confirm"><input type="checkbox" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />I have checked every question, correct answer and any Quran text.</label>}
        <button ref={addRef} type="button" className="cw-button cw-primary" disabled={!canAdd} onClick={add}>
          {selected.length ? `${mode === "replace" && existingCount ? "Replace with" : "Add"} ${selected.length} ${selected.length === 1 ? "question" : "questions"}` : "No questions selected"}
        </button>
      </>}
    </div>}

    <ConfirmationModal open={confirming} danger title={`Replace ${existingCount} existing ${existingCount === 1 ? "question" : "questions"}?`}
      description={`The quiz will have the ${selected.length} new ${selected.length === 1 ? "question" : "questions"} instead. You can still cancel your changes before saving.`}
      confirmLabel="Replace questions" returnFocus={addRef}
      onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); onAdd(selected.map(item => item.question), "replace"); }} />
  </section>;
}
