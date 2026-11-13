import { useMemo, useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';

/** Finds an "@partial name" being typed immediately before the caret. */
function activeMention(text, caret) {
  const match = text.slice(0, caret).match(/(?:^|[^\w@])@([^\s@]*(?: [^\s@]*)?)$/);
  return match ? { query: match[1].toLowerCase(), start: caret - match[1].length - 1 } : null;
}

export default function CommentComposer({ members, initialValue = '', submitLabel, onSubmit, onCancel, autoFocus = false }) {
  const [text, setText] = useState(initialValue);
  const [caret, setCaret] = useState(0);
  const [highlight, setHighlight] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const mention = activeMention(text, caret);
  const suggestions = useMemo(() => {
    if (!mention || dismissed) return [];
    return members.filter((m) => m.name.toLowerCase().includes(mention.query)).slice(0, 6);
  }, [members, mention?.query, dismissed]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateCaret = (event) => setCaret(event.target.selectionStart);

  const insertMention = (member) => {
    const before = text.slice(0, mention.start);
    const after = text.slice(caret);
    const inserted = `@${member.name} `;
    const nextCaret = before.length + inserted.length;
    setText(before + inserted + after);
    setCaret(nextCaret);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const submit = async () => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      const saved = await onSubmit(trimmed);
      if (saved && !onCancel) setText('');
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (event) => {
    if (suggestions.length > 0) {
      const count = suggestions.length;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setHighlight((i) => (i + 1) % count);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setHighlight((i) => (i - 1 + count) % count);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        insertMention(suggestions[Math.min(highlight, count - 1)]);
        return;
      }
      if (event.key === 'Escape') {
        event.stopPropagation();
        setDismissed(true);
        return;
      }
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape' && onCancel) {
      event.stopPropagation();
      onCancel();
    }
  };

  return (
    <div className="relative">
      <textarea
        ref={inputRef}
        rows={2}
        autoFocus={autoFocus}
        className="input min-h-16 resize-y"
        placeholder="Write a comment. Type @ to mention a teammate."
        aria-label="Comment"
        maxLength={5000}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          updateCaret(event);
          setHighlight(0);
          setDismissed(false);
        }}
        onSelect={updateCaret}
        onKeyDown={onKeyDown}
      />

      {suggestions.length > 0 && (
        <ul role="listbox" aria-label="Mention a teammate" className="absolute bottom-full left-0 z-20 mb-1 w-64 rounded-xl border border-line bg-white p-1 shadow-lift">
          {suggestions.map((member, index) => (
            <li key={member.id} role="option" aria-selected={index === highlight}>
              <button
                type="button"
                className={`menu-item ${index === highlight ? 'bg-paper' : ''}`}
                onMouseDown={(event) => {
                  event.preventDefault();
                  insertMention(member);
                }}
              >
                <Avatar user={member} size="xs" />
                <span className="truncate">{member.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-1.5 flex items-center gap-1.5">
        <button type="button" className="btn btn-primary" onClick={submit} disabled={busy || !text.trim()}>
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
