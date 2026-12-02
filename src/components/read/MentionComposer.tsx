"use client";

import { createPortal } from "react-dom";
import { firstNameOf } from "@/lib/names";
import {
  useEffect,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { Schema, type Node as DocNode } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { baseKeymap } from "@tiptap/pm/commands";
import { history, redo, undo } from "@tiptap/pm/history";
import { keymap } from "@tiptap/pm/keymap";
import Avatar from "@/components/shared/Avatar";
import { type CommentBody } from "@/lib/comment-mentions";
import type { CommentAuthor } from "@/types";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: {
      content: "inline*",
      group: "block",
      parseDOM: [{ tag: "p" }],
      toDOM: () => ["p", 0],
    },
    text: { group: "inline" },
    mention: {
      group: "inline",
      inline: true,
      atom: true,
      selectable: false,
      attrs: { id: {}, label: {} },
      leafText: (node) => node.attrs.label,
      toDOM: (node) => [
        "strong",
        { "data-mention": node.attrs.id, style: "font-weight:700" },
        node.attrs.label,
      ],
    },
  },
});

function bodyOf(doc: DocNode): CommentBody {
  const body: CommentBody = { text: "", mentions: [] };
  doc.forEach((p, _, index) => {
    if (index) body.text += "\n";
    p.forEach((node) => {
      if (node.type === schema.nodes.mention) {
        const { id, label } = node.attrs;
        body.mentions.push({ id, label, start: body.text.length });
        body.text += label;
      } else body.text += node.textContent;
    });
  });
  return body;
}

function docOf(body: CommentBody) {
  const blocks: DocNode[] = [];
  let offset = 0;
  for (const line of body.text.split("\n")) {
    let end = offset;
    const nodes: DocNode[] = [];
    for (const m of body.mentions.filter(
      (m) => m.start >= offset && m.start < offset + line.length
    )) {
      if (m.start > end) nodes.push(schema.text(body.text.slice(end, m.start)));
      nodes.push(schema.nodes.mention.create({ id: m.id, label: m.label }));
      end = m.start + m.label.length;
    }
    if (end < offset + line.length)
      nodes.push(schema.text(body.text.slice(end, offset + line.length)));
    blocks.push(schema.nodes.paragraph.create(null, nodes));
    offset += line.length + 1;
  }
  return schema.nodes.doc.create(null, blocks);
}

const empty: CommentBody = { text: "", mentions: [] };
export function useMentionDraft() {
  const [body, update] = useState<CommentBody>(empty);
  const clear = useCallback(() => update(empty), []);
  return { ...body, update, clear };
}

type Person = CommentAuthor & {
  firstName: string | null;
  lastName: string | null;
};
type Props = {
  ref: RefObject<HTMLElement | null>;
  draft: ReturnType<typeof useMentionDraft>;
  pieceId: string;
  riffId: string | null;
  placeholder: string;
  rows: number;
  style: CSSProperties;
  onKeyDown?: (event: KeyboardEvent) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onClick?: (e: React.MouseEvent) => void;
};
function triggerAt(state: EditorState) {
  const { empty, $from } = state.selection;
  if (!empty) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, "", "\uFFFC");
  const match = /(?:^|[^\p{L}\p{N}_@])@([\p{L}\p{M}\p{N}_.'-]{0,64})$/u.exec(
    before
  );
  if (!match) return null;
  return {
    query: match[1],
    from: $from.pos - match[1].length - 1,
    to: $from.pos,
  };
}

export default function MentionComposer(props: Props) {
  const { draft, pieceId, riffId, ref } = props;
  const host = useRef<HTMLDivElement>(null),
    view = useRef<EditorView | null>(null);
  const [trigger, setTrigger] = useState<ReturnType<typeof triggerAt>>(null);
  const [active, setActive] = useState(0);
  const [result, setResult] = useState<{
    url: string;
    people: Person[];
  } | null>(null);
  const listId = useId();
  const params = new URLSearchParams({ q: trigger?.query ?? "" });
  if (riffId) params.set("riff", riffId);
  const url = trigger
    ? `/api/pieces/${pieceId}/mention-candidates?${params}`
    : "";
  const people = url && result?.url === url ? result.people : [];
  const current = Math.min(active, people.length - 1);

  const menu = useRef<HTMLDivElement>(null);
  const showMenu = people.length > 0;
  useLayoutEffect(() => {
    const anchor = host.current;
    const list = menu.current;
    if (!anchor || !list || !showMenu) return;
    const viewport = window.visualViewport;
    function positionMenu() {
      if (!anchor || !list) return;
      const rect = anchor.getBoundingClientRect();
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const below = bottom - rect.bottom - 8;
      const above = rect.top - top - 8;
      const openUp = below < 120 && above > below;
      list.style.width = `${rect.width}px`;
      list.style.left = `${rect.left}px`;
      list.style.maxHeight = `${Math.max(0, Math.min(120, openUp ? above : below))}px`;
      list.style.top = `${openUp ? rect.top - 4 - list.offsetHeight : rect.bottom + 4}px`;
    }
    positionMenu();
    const observer = new ResizeObserver(positionMenu);
    observer.observe(anchor);
    observer.observe(list);
    window.addEventListener("scroll", positionMenu, true);
    window.addEventListener("resize", positionMenu);
    viewport?.addEventListener("resize", positionMenu);
    viewport?.addEventListener("scroll", positionMenu);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", positionMenu, true);
      window.removeEventListener("resize", positionMenu);
      viewport?.removeEventListener("resize", positionMenu);
      viewport?.removeEventListener("scroll", positionMenu);
    };
  }, [showMenu]);

  function pick(person: Person) {
    const editor = view.current;
    if (!editor) return;
    const range = triggerAt(editor.state);
    if (!range || range.query !== trigger?.query) return;
    const label = firstNameOf(person);
    const { $from } = editor.state.selection;
    const after = $from.parent.textBetween(
      $from.parentOffset,
      $from.parent.content.size,
      "",
      "\uFFFC"
    );
    const suffix = after.match(/^[\p{L}\p{M}\p{N}_'-]*/u)?.[0] ?? "";
    const next = after.slice(suffix.length);
    const tr = editor.state.tr.replaceWith(
      range.from,
      range.to + suffix.length,
      schema.nodes.mention.create({ id: person.id, label })
    );
    let cursor = range.from + 1;
    if (!next || !/^[\s.,!?;:)]/.test(next)) tr.insertText(" ", cursor++);
    else if (/^\s/.test(next)) cursor++;
    editor.dispatch(tr.setSelection(TextSelection.create(tr.doc, cursor)));
    editor.focus();
    setTrigger(null);
  }
  function handleKey(event: KeyboardEvent) {
    if (
      people.length &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.isComposing
    ) {
      if (["Enter", "Escape", "ArrowDown", "ArrowUp"].includes(event.key)) {
        event.stopPropagation();
        event.preventDefault();
        if (event.key === "Escape") setTrigger(null);
        else if (event.key === "Enter") pick(people[current]);
        else
          setActive(
            (current + (event.key === "ArrowDown" ? 1 : -1) + people.length) %
              people.length
          );
        return true;
      }
    }
    props.onKeyDown?.(event);
    return (
      event.defaultPrevented ||
      ((event.metaKey || event.ctrlKey) && event.key === "Enter")
    );
  }
  const latest = useRef({ props, handleKey });
  useLayoutEffect(() => {
    latest.current = { props, handleKey };
  });
  useLayoutEffect(() => {
    const initial = latest.current.props;
    // An edit opens on the existing comment with the cursor after its last word.
    const doc = docOf(initial.draft);
    const editor = new EditorView(host.current, {
      state: EditorState.create({
        doc,
        selection: TextSelection.atEnd(doc),
        plugins: [
          history(),
          keymap({ "Mod-z": undo, "Shift-Mod-z": redo, "Mod-y": redo }),
          keymap(baseKeymap),
        ],
      }),
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": initial.placeholder,
        "aria-autocomplete": "list",
      },
      handleKeyDown: (_, e) => latest.current.handleKey(e),
      dispatchTransaction(this: EditorView, tr) {
        const state = this.state.apply(tr);
        this.updateState(state);
        if (tr.docChanged) latest.current.props.draft.update(bodyOf(state.doc));
        if (tr.docChanged || tr.selectionSet) {
          setTrigger(triggerAt(state));
          setActive(0);
        }
      },
    });
    view.current = editor;
    ref.current = editor.dom;
    return () => {
      view.current = null;
      ref.current = null;
      editor.destroy();
    };
  }, [ref]);

  useLayoutEffect(() => {
    const editor = view.current;
    if (!editor) return;
    // Form reset after submit/cancel also clears the previous draft's undo history.
    if (!draft.text && editor.state.doc.content.size > 2)
      editor.updateState(
        EditorState.create({ doc: docOf(empty), plugins: editor.state.plugins })
      );
    editor.dom.dataset.empty = String(!draft.text);
    editor.dom.dataset.placeholder = props.placeholder;
    editor.dom.style.minHeight = `${props.rows * 1.5}em`;
    if (people.length) {
      editor.dom.setAttribute("aria-controls", listId);
      editor.dom.setAttribute("aria-activedescendant", `${listId}-${current}`);
    } else {
      editor.dom.removeAttribute("aria-controls");
      editor.dom.removeAttribute("aria-activedescendant");
    }
  }, [
    draft.text,
    props.placeholder,
    props.rows,
    people.length,
    listId,
    current,
  ]);

  useEffect(() => {
    if (!url) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(url, { signal: abort.signal });
        if (res.ok) {
          const { candidates } = await res.json();
          if (!abort.signal.aborted) setResult({ url, people: candidates });
        }
      } catch {
        /* A superseded or offline search leaves ordinary typing available. */
      }
    }, 120);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [url]);

  return (
    <div
      style={{ flex: 1, minWidth: 0, width: "100%" }}
      onClick={props.onClick}
    >
      <div
        ref={host}
        className="comment-mention-editor"
        style={{
          ...props.style,
          boxSizing: "border-box",
          width: "100%",
          maxHeight: props.rows === 1 ? 156 : undefined,
          overflowY: "auto",
        }}
        onFocus={props.onFocus}
        onBlur={() => {
          setTrigger(null);
          props.onBlur?.();
        }}
      />
      {showMenu &&
        createPortal(
          <div
            ref={menu}
            role="listbox"
            data-mention-menu="true"
            onPointerDown={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            id={listId}
            aria-label="People to mention"
            style={{
              position: "fixed",
              zIndex: 1001,
              boxSizing: "border-box",
              border: "2px solid #000000",
              boxShadow: "4px 4px 0px 0px #000000",
              background: "#FFFFFF",
              maxHeight: 120,
              overflowY: "auto",
            }}
          >
            {people.map((person, i) => {
              const name =
                person.name?.trim() ||
                [person.firstName, person.lastName].filter(Boolean).join(" ");
              return (
                <button
                  key={person.id}
                  type="button"
                  role="option"
                  aria-selected={i === current}
                  id={`${listId}-${i}`}
                  tabIndex={-1}
                  onPointerDown={(e) => e.preventDefault()}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    pick(person);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 12px",
                    border: "none",
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "14px",
                    color: "#000000",
                    width: "100%",
                    textAlign: "left",
                    cursor: "pointer",
                    background: i === current ? "#F5F5F5" : "#FFFFFF",
                  }}
                >
                  <Avatar user={person} size={24} />
                  <span>
                    {name || person.username}
                    {name && person.username && (
                      <small
                        style={{
                          fontFamily: "var(--font-dm-sans)",
                          color: "#808080",
                        }}
                      >
                        {" "}
                        @{person.username}
                      </small>
                    )}
                  </span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
