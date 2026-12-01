import { useCallback, useEffect, useRef, useState } from "react";
import CopyButton from "../common/CopyButton";
import { MethodTag, InlineCode } from "../common/Tags";
import { ViewLoading } from "./shared";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";
import { useAsyncData } from "../../hooks/useAsyncData";
import { setHash } from "../../lib/hash";

function DocBlock({ block, index, fillKey }) {
  if (block.h) return <h5>{block.h}</h5>;
  if (block.p) return <p><InlineCode text={block.p} /></p>;
  if (block.ul) return <ul>{block.ul.map((li, i) => <li key={i}><InlineCode text={li} /></li>)}</ul>;
  if (block.code) {
    return (
      <pre>
        <CopyButton data-action="copy-code" data-i={index} message="Code sample copied" getText={() => fillKey(block.code, true)} />
        <code>{fillKey(block.code)}</code>
      </pre>
    );
  }
  if (block.table) {
    return (
      <div className="v-table">
        <table>
          <thead><tr>{block.table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {block.table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><InlineCode text={c} /></td>)}</tr>)}
          </tbody>
        </table>
      </div>
    );
  }
  return null;
}

function DocArticle({ doc, articles, onOpen }) {
  const { fillKey } = usePortal();
  const i = articles.findIndex((a) => a.slug === doc.slug);
  const prev = articles[i - 1], next = articles[i + 1];
  let codeIndex = 0;

  return (
    <article className="doc" id="docArticle">
      <h4>{doc.title}</h4>
      {doc.kind === "endpoint"
        ? <div className="doc__path"><MethodTag method={doc.method} /><span>{doc.path}</span></div>
        : <p className="doc__summary">{doc.summary}</p>}
      {doc.blocks.map((b, k) => <DocBlock key={k} block={b} index={b.code ? codeIndex++ : null} fillKey={fillKey} />)}
      <div className="doc__foot">
        {prev
          ? <button type="button" className="btn btn--sm btn--ghost" data-action="doc" data-slug={prev.slug} onClick={() => onOpen(prev.slug)}>← {prev.title}</button>
          : <span></span>}
        {next && <button type="button" className="btn btn--sm btn--ghost" data-action="doc" data-slug={next.slug} onClick={() => onOpen(next.slug)}>{next.title} →</button>}
      </div>
    </article>
  );
}

export default function DocsView({ arg, bodyRef }) {
  const { completeStep } = usePortal();
  const toast = useToast();
  const list = useAsyncData(() => api.listDocs());
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const open = useCallback((slug, initial) => api.getDoc(slug).then((d) => {
    if (!alive.current) return;
    setDoc(d);
    setHash("docs/" + d.slug);
    if (!initial && bodyRef.current) bodyRef.current.scrollTop = 0;
  }, (err) => {
    if (initial) setError(err);
    else toast("Couldn't open that article", "error");
  }), [bodyRef, toast]);

  useEffect(() => {
    if (!list.data) return;
    const articles = list.data.articles;
    const cur = articles.find((a) => a.slug === arg) || articles[0];
    open(cur.slug, true).then(() => { if (alive.current) completeStep("read_docs"); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data]);

  if (!list.data || !doc) return <ViewLoading error={list.error || error} />;

  const { categories, articles } = list.data;
  return (
    <div className="docs">
      <nav className="docs__nav" aria-label="Documentation">
        {categories.map((c) => {
          const items = articles.filter((a) => a.category === c);
          if (!items.length) return null;
          return [
            <h5 key={c}>{c}</h5>,
            ...items.map((a) => (
              <button
                key={a.slug}
                type="button"
                className={"docs__link" + (a.slug === doc.slug ? " is-active" : "")}
                data-action="doc"
                data-slug={a.slug}
                onClick={() => open(a.slug)}
              >
                {a.kind === "endpoint" && <MethodTag method={a.method} />}
                <span>{a.title}</span>
              </button>
            ))
          ];
        })}
      </nav>
      <DocArticle doc={doc} articles={articles} onOpen={open} />
    </div>
  );
}
