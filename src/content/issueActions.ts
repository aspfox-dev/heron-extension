/**
 * Issue action enhancements — injected on issue detail pages.
 *
 * Phase 1: injects a "Copy as task" button into the issue header toolbar.
 * Formats the issue as a task card in the user's preferred format
 * (Markdown, Notion block, or Linear issue format). Full template engine
 * and review comment templates come in Phase 2.
 */

import type { StorageSchema } from '@/storage';

const BUTTON_ID = 'heron-copy-task-btn';

// ─── Format logic ─────────────────────────────────────────────────────────────

interface IssueMetadata {
  number: number;
  title: string;
  url: string;
  repo: string;
  labels: string[];
}

function scrapeIssueMetadata(): IssueMetadata | null {
  const titleEl = document.querySelector<HTMLElement>('.js-issue-title, [data-testid="issue-title"]');
  if (titleEl === null) return null;

  const title = titleEl.textContent?.trim() ?? '';
  const url = window.location.href;

  const match = window.location.pathname.match(/^\/([^/]+\/[^/]+)\/issues\/(\d+)/);
  if (match === null) return null;

  const repo = match[1];
  const number = parseInt(match[2], 10);

  const labels = Array.from(
    document.querySelectorAll<HTMLElement>('.js-issue-labels .IssueLabel, [data-testid="labels"] a'),
  ).map((el) => el.textContent?.trim() ?? '');

  return { number, title, url, repo, labels };
}

type TaskFormat = StorageSchema['defaultTaskFormat'];

function formatAsTask(meta: IssueMetadata, format: TaskFormat): string {
  switch (format) {
    case 'markdown':
      return [
        `- [ ] **${meta.repo}#${meta.number}** — ${meta.title}`,
        `  ${meta.url}`,
        meta.labels.length > 0 ? `  Labels: ${meta.labels.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('\n');

    case 'notion':
      // Notion clipboard format — plain text that Notion interprets as a
      // checkbox block when pasted
      return `☐ ${meta.title} (${meta.repo}#${meta.number})\n${meta.url}`;

    case 'linear':
      // Linear's issue format: title on first line, description on second
      return `${meta.title}\n\nGitHub: ${meta.url}\nRepo: ${meta.repo} #${meta.number}${
        meta.labels.length > 0 ? `\nLabels: ${meta.labels.join(', ')}` : ''
      }`;
  }
}

// ─── Button injection ─────────────────────────────────────────────────────────

function buildButton(): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.id = BUTTON_ID;
  btn.setAttribute('data-heron', 'true');
  btn.type = 'button';
  btn.textContent = 'Copy as task';
  btn.style.cssText = [
    'display: inline-flex',
    'align-items: center',
    'gap: 4px',
    'padding: 3px 10px',
    'font-size: 12px',
    'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    'font-weight: 500',
    'color: #e6edf3',
    'background: #21262d',
    'border: 1px solid #30363d',
    'border-radius: 6px',
    'cursor: pointer',
    'line-height: 20px',
    'white-space: nowrap',
    'transition: background 0.1s',
  ].join('; ');

  btn.addEventListener('mouseenter', () => {
    btn.style.background = '#30363d';
  });
  btn.addEventListener('mouseleave', () => {
    btn.style.background = '#21262d';
  });

  btn.addEventListener('click', () => {
    const meta = scrapeIssueMetadata();
    if (meta === null) return;

    chrome.storage.local.get('defaultTaskFormat', (result: Record<string, unknown>) => {
      const format = (result['defaultTaskFormat'] as TaskFormat | undefined) ?? 'markdown';
      const text = formatAsTask(meta, format);
      navigator.clipboard
        .writeText(text)
        .then(() => {
          btn.textContent = 'Copied!';
          setTimeout(() => {
            btn.textContent = 'Copy as task';
          }, 2000);
        })
        .catch(() => {
          btn.textContent = 'Copy failed';
          setTimeout(() => {
            btn.textContent = 'Copy as task';
          }, 2000);
        });
    });
  });

  return btn;
}

function inject(): void {
  if (document.getElementById(BUTTON_ID) !== null) return;

  // GitHub's issue action toolbar — find the most stable anchor point
  const toolbar =
    document.querySelector<HTMLElement>('.gh-header-actions') ??
    document.querySelector<HTMLElement>('[data-testid="issue-header-actions"]');

  if (toolbar === null) return;

  const btn = buildButton();
  toolbar.appendChild(btn);
}

// ─── Public interface ─────────────────────────────────────────────────────────

export function initIssueActions(): void {
  inject();
}

export function destroyIssueActions(): void {
  document.getElementById(BUTTON_ID)?.remove();
}
