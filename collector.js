// Tech Docs Collector JavaScript
document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('collector-form');
    const collectBtn = document.getElementById('collect-btn');
    const btnText = collectBtn.querySelector('.btn-text');
    const loadingSpinner = collectBtn.querySelector('.loading-spinner');
    const statusDiv = document.getElementById('status');
    const progressDiv = document.getElementById('progress');
    const progressFill = document.querySelector('.progress-fill');
    const progressText = document.querySelector('.progress-text');
    const previewFrame = document.getElementById('preview-frame');
    const partsList = document.getElementById('parts-list');
    const previewCount = document.getElementById('preview-count');
    const sampleBtn = document.getElementById('sample-btn');

    // State
    let parts = [];
    let currentPartIndex = -1;

    // Expose to window for iframe cross-frame calls
    window.previewPart = previewPart;

    // Turndown
    const turndownService = new TurndownService({
        headingStyle: 'atx',
        codeBlockStyle: 'fenced',
        emDelimiter: '*',
        strongDelimiter: '**'
    });

    turndownService.addRule('removeNoise', {
        filter: ['script', 'style', 'nav', 'header', 'footer'],
        replacement: () => ''
    });

    turndownService.addRule('cleanLinks', {
        filter: 'a',
        replacement: (content, node) => {
            const href = node.getAttribute('href') || '';
            if (href.startsWith('javascript:') || href === '#') return content;
            return `[${content}](${href})`;
        }
    });

    // ── Form Submit ──────────────────────────────────────────────────

    form.addEventListener('submit', async function(e) {
        e.preventDefault();

        const documentTitle = document.getElementById('document-title').value.trim();
        const urlsText = document.getElementById('document-urls').value.trim();
        const contentSelector = document.getElementById('content-selector').value.trim() || null;

        if (!documentTitle || !urlsText) {
            showStatus('Please fill in all required fields.', 'error');
            return;
        }

        const urlList = urlsText.split('\n').map(u => u.trim()).filter(u => u.length > 0);
        if (urlList.length === 0) {
            showStatus('Please provide at least one valid URL.', 'error');
            return;
        }

        await startCollection(documentTitle, urlList, contentSelector);
    });

    sampleBtn.addEventListener('click', () => {
        document.getElementById('document-title').value = 'Sample Tech Documentation';
        document.getElementById('document-urls').value =
            'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API\n' +
            'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise\n' +
            'https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API';
        document.getElementById('content-selector').value = '.main-page-content';
    });

    // ── Collection ──────────────────────────────────────────────────

    async function startCollection(documentTitle, urlList, contentSelector) {
        try {
            setLoading(true);
            showProgress(true);

            // Init preview
            parts = urlList.map((url, i) => ({
                index: i,
                title: `Part ${i + 1}`,
                url: url,
                markdown: '',
                done: false,
                error: false
            }));
            currentPartIndex = -1;
            renderPartsList();
            showEmptyState();

            const total = urlList.length;
            const doneParts = [];

            for (let i = 0; i < urlList.length; i++) {
                const url = urlList[i];
                const pct = Math.round(((i + 1) / total) * 100);
                updateProgress(pct, `[${i + 1}/${total}] ${shortenUrl(url)}`);

                if (!url.trim()) continue;

                try {
                    const resp = await fetch(url, {
                        method: 'GET',
                        mode: 'no-cors',
                        credentials: 'omit',
                        headers: {
                            'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
                            'Accept-Language': 'en-US,en;q=0.9'
                        }
                    });
                    const html = await resp.text();

                    const extracted = extractContent(html, contentSelector, url);
                    let markdown = '';

                    if (extracted.error) {
                        markdown = `*${extracted.content}*`;
                        parts[i] = {
                            ...parts[i],
                            title: extracted.title,
                            markdown,
                            done: true,
                            error: true
                        };
                    } else {
                        try {
                            markdown = turndownService.turndown(extracted.content);
                        } catch (e) {
                            markdown = `*Conversion error: ${e.message}*`;
                        }
                        parts[i] = {
                            ...parts[i],
                            title: extracted.title,
                            markdown,
                            done: true,
                            error: false
                        };
                    }

                } catch (err) {
                    parts[i] = {
                        ...parts[i],
                        title: `Error: ${shortenUrl(url)}`,
                        markdown: `*Fetch failed: ${err.message}*`,
                        done: true,
                        error: true
                    };
                }

                doneParts.push(parts[i]);
                currentPartIndex = i;
                renderPartsList();
                previewPart(i);
            }

            updateProgress(100, 'Done!');
            showStatus(`✅ Collected ${doneParts.length} / ${total} pages`, 'success');

            // Download final file
            const finalMd = generateMarkdown(documentTitle, doneParts);
            downloadFile(documentTitle, finalMd);

        } catch (err) {
            showStatus(`Error: ${err.message}`, 'error');
        } finally {
            setLoading(false);
            setTimeout(() => showProgress(false), 3000);
        }
    }

    // ── Parts List ───────────────────────────────────────────────────

    function renderPartsList() {
        partsList.innerHTML = '';

        const doneCount = parts.filter(p => p.done).length;
        previewCount.textContent = doneCount > 0
            ? `${doneCount} / ${parts.length} rendered`
            : parts.length > 0
                ? `${parts.length} pages`
                : '';

        parts.forEach((part, i) => {
            const chip = document.createElement('div');
            chip.className = 'part-chip';

            if (!part.done) {
                chip.classList.add('pending');
                chip.innerHTML = `<span class="chip-icon">⏳</span>${escapeHtml(part.title)}`;
            } else {
                chip.classList.add('done');
                if (i === currentPartIndex) chip.classList.add('active');
                const icon = part.error ? '❌' : '✅';
                chip.innerHTML = `<span class="chip-icon">${icon}</span>${escapeHtml(truncate(part.title, 28))}`;

                chip.addEventListener('click', () => {
                    currentPartIndex = i;
                    renderPartsList();
                    previewPart(i);
                });
            }

            partsList.appendChild(chip);
        });
    }

    // ── Preview ─────────────────────────────────────────────────────

    function previewPart(index) {
        const part = parts[index];
        if (!part || !part.done) return;

        const docTitle = document.getElementById('document-title').value.trim() || 'Preview';
        const renderedHtml = renderMarkdown(docTitle, part.title, part.markdown);
        previewFrame.srcdoc = renderedHtml;
    }

    function showEmptyState() {
        previewFrame.srcdoc = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#bbb;font-size:14px;font-family:-apple-system,sans-serif;flex-direction:column;gap:12px;">
  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 9h6M9 12h6M9 15h4"/></svg>
  <span>No part selected — click a part to preview</span>
</div>`;
    }

    function renderMarkdown(docTitle, partTitle, md) {
        const body = markdownToHtml(md);
        const toc = parts.length > 1
            ? `<div class="doc-toc">
                <div class="doc-toc-title">Contents</div>
                ${parts.map((p, i) => {
                    const cls = i === currentPartIndex ? 'active' : p.error ? 'error' : '';
                    return `<div class="${cls}" onclick="parent.previewPart(${i})" style="cursor:pointer;">
                        <span class="toc-icon">${p.error ? '❌' : (p.done ? '✅' : '⏳')}</span>
                        ${escapeHtml(p.title)}
                    </div>`;
                }).join('')}
               </div>`
            : '';

        return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(docTitle)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { height: 100%; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    line-height: 1.7;
    color: #222;
    background: #fff;
    display: flex;
    flex-direction: column;
  }
  .doc-header {
    background: linear-gradient(135deg,#667eea,#764ba2);
    color: white;
    padding: 18px 28px 14px;
    flex-shrink: 0;
  }
  .doc-header h1 { font-size: 1.15em; font-weight: 700; margin-bottom: 2px; }
  .doc-header .doc-url { font-size: 0.75em; opacity: 0.8; word-break: break-all; }
  .doc-body { display: flex; flex: 1; overflow: hidden; }
  .doc-toc {
    width: 220px;
    flex-shrink: 0;
    border-right: 1px solid #eee;
    padding: 14px 10px;
    overflow-y: auto;
    background: #fafafa;
    font-size: 12px;
  }
  .doc-toc-title {
    font-weight: 700;
    font-size: 0.75em;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #999;
    margin-bottom: 8px;
    padding: 0 6px;
  }
  .doc-toc > div {
    padding: 5px 6px;
    border-radius: 5px;
    cursor: default;
    display: flex;
    align-items: center;
    gap: 4px;
    margin-bottom: 2px;
    color: #555;
    transition: background 0.1s;
    word-break: break-word;
  }
  .doc-toc > div:hover { background: #eee; }
  .doc-toc > div.active { background: #eef0ff; color: #667eea; font-weight: 600; }
  .doc-toc > div.error { color: #c62828; }
  .toc-icon { flex-shrink: 0; }
  .doc-content {
    flex: 1;
    padding: 24px 32px;
    overflow-y: auto;
    max-width: 860px;
  }
  h1 { font-size: 1.5em; margin: 0 0 16px; padding-bottom: 10px; border-bottom: 2px solid #667eea; color: #1a1a1a; }
  h2 { font-size: 1.2em; margin: 24px 0 10px; color: #333; }
  h3 { font-size: 1em; margin: 18px 0 8px; color: #444; }
  p { margin-bottom: 14px; }
  code {
    background: #f0f0f0;
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 0.875em;
    font-family: 'Monaco', 'Menlo', monospace;
  }
  pre {
    background: #f4f4f4;
    padding: 16px;
    border-radius: 7px;
    overflow-x: auto;
    border: 1px solid #e0e0e0;
    margin-bottom: 16px;
    font-size: 0.85em;
    line-height: 1.5;
  }
  pre code { background: none; padding: 0; }
  blockquote {
    border-left: 4px solid #667eea;
    margin: 14px 0;
    padding: 8px 16px;
    background: #f9f9ff;
    border-radius: 0 6px 6px 0;
    color: #555;
  }
  ul, ol { margin: 0 0 14px 22px; }
  li { margin-bottom: 4px; }
  hr { border: none; border-top: 1px solid #eee; margin: 24px 0; }
  a { color: #667eea; text-decoration: none; }
  a:hover { text-decoration: underline; }
  img { max-width: 100%; border-radius: 6px; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 16px; }
  th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; }
  th { background: #f4f4f4; }
  strong { font-weight: 700; }
  em { font-style: italic; }
</style>
</head>
<body>
<div class="doc-header">
  <h1>${escapeHtml(docTitle)}</h1>
</div>
<div class="doc-body">
  ${toc}
  <div class="doc-content">
    ${body}
  </div>
</div>
</body>
</html>`;
    }

    function markdownToHtml(md) {
        const esc = s => {
            const d = document.createElement('div');
            d.textContent = s;
            return d.innerHTML;
        };

        let h = esc(md);

        // Code blocks
        h = h.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) =>
            `<pre><code>${esc(code.trim())}</code></pre>`);

        // Inline code
        h = h.replace(/`([^`]+)`/g, '<code>$1</code>');

        // Headers
        h = h.replace(/^### (.+)$/gm, '<h3>$1</h3>');
        h = h.replace(/^## (.+)$/gm, '<h2>$1</h2>');
        h = h.replace(/^# (.+)$/gm, '<h1>$1</h1>');

        // Bold / italic
        h = h.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
        h = h.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        h = h.replace(/\*(.+?)\*/g, '<em>$1</em>');

        // Links & images
        h = h.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">');
        h = h.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>');

        // Blockquote
        h = h.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');

        // HR
        h = h.replace(/^---$/gm, '<hr>');

        // Lists
        h = h.replace(/^- (.+)$/gm, '<li>$1</li>');
        h = h.replace(/(<li>[\s\S]+?<\/li>(\n|$))+/g, m => '<ul>' + m + '</ul>');

        // Paragraphs
        h = h.split(/\n{2,}/).map(block => {
            block = block.trim();
            if (!block) return '';
            if (/^<(h[1-6]|ul|ol|pre|blockquote|hr|img)/.test(block)) return block;
            return '<p>' + block.replace(/\n/g, '<br>') + '</p>';
        }).join('\n');

        // ── Fix malformed headers via DOM ──────────────────────────────
        // Turndown converts <h1>Title</h1> into "#\nTitle" instead of "# Title"
        // We detect headers with empty/broken text and merge the next sibling
        const fixDoc = document.createElement('div');
        fixDoc.innerHTML = h;

        ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].forEach(tag => {
            fixDoc.querySelectorAll(tag).forEach(el => {
                const text = el.textContent.trim();
                // If header is empty or only contains "#" chars — broken by Turndown
                if (!text || /^#+$/.test(text)) {
                    const next = el.nextElementSibling;
                    if (next && next.tagName !== 'H1' && next.tagName !== 'H2' &&
                        next.tagName !== 'H3' && next.tagName !== 'H4' &&
                        next.tagName !== 'H5' && next.tagName !== 'H6') {
                        // Merge next sibling's text into this header
                        el.textContent = (el.textContent + ' ' + next.textContent).trim();
                        next.remove();
                    }
                }
            });
        });

        h = fixDoc.innerHTML;

        return h;
    }

    // ── Download ─────────────────────────────────────────────────────

    function generateMarkdown(docTitle, doneParts) {
        let md = `# ${docTitle}\n\n`;
        md += `*Generated on ${new Date().toLocaleString()}*\n\n---\n\n`;

        doneParts.forEach((part, i) => {
            md += `# ${part.title}\n\n`;
            md += part.markdown.trim();
            if (i < doneParts.length - 1) md += '\n\n---\n\n';
        });

        return md;
    }

    function downloadFile(title, content) {
        const filename = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md`;
        const blob = new Blob([content], { type: 'text/markdown' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }

    // ── Helpers ──────────────────────────────────────────────────────

    function extractContent(html, selector, url) {
        try {
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const title = doc.title || 'Untitled';

            let content = '';
            if (selector) {
                const el = doc.querySelector(selector);
                content = el ? el.innerHTML : tryFallback(doc, selector);
            } else {
                content = tryFallback(doc, null);
            }

            return {
                title,
                content: stripAnchorsInHeaders(cleanHtml(content.trim())),
                error: false
            };
        } catch (e) {
            return {
                title: `Error: ${shortenUrl(url)}`,
                content: `Parse error: ${e.message}`,
                error: true
            };
        }
    }

    function tryFallback(doc, userSelector) {
        const list = ['main', '[role="main"]', '.main-content', '.content',
            '.post-content', '.article-content', 'article', '.entry-content',
            '#content', '.page-content'];
        for (const s of list) {
            const el = doc.querySelector(s);
            if (el) return el.innerHTML || '';
        }
        if (userSelector) return `Selector "${userSelector}" not found. Fallbacks also failed.`;
        return doc.body ? (doc.body.innerHTML || '') : '';
    }

    function cleanHtml(html) {
        const div = document.createElement('div');
        div.innerHTML = html;
        ['script', 'style', 'nav', '.sidebar', '.comments', '.ads',
         '.breadcrumb', '.navigation', '.social-sharing'].forEach(sel => {
            div.querySelectorAll(sel).forEach(el => el.remove());
        });
        return div.innerHTML.trim();
    }

    // Strip anchors AND flatten nested elements inside h1–h6 before Turndown sees them.
    // Turndown misbehaves on headings that contain divs/spans — so we replace each heading
    // with a plain text version using only its textContent.
    function stripAnchorsInHeaders(html) {
        const div = document.createElement('div');
        div.innerHTML = html;

        ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].forEach(tag => {
            div.querySelectorAll(tag).forEach(h => {
                // Replace heading with a plain heading containing only the visible text
                const text = h.textContent || '';
                const plain = document.createElement(tag);
                plain.textContent = text.replace(/\u200B/g, ''); // strip zero-width spaces
                h.replaceWith(plain);
            });
        });

        // Also strip remaining anchor tags with href="#..." (copy-link buttons)
        div.querySelectorAll('a[href="#"], a[href^="#"]').forEach(a => {
            a.replaceWith(document.createTextNode(a.innerText || ''));
        });

        return div.innerHTML;
    }

    function escapeHtml(s) {
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    }

    function truncate(s, max) {
        return s.length > max ? s.slice(0, max) + '…' : s;
    }

    function shortenUrl(url) {
        try {
            return new URL(url).pathname.replace(/\/$/, '') || url;
        } catch {
            return url.length > 40 ? url.slice(0, 40) + '…' : url;
        }
    }

    function setLoading(loading) {
        collectBtn.disabled = loading;
        btnText.style.display = loading ? 'none' : 'inline';
        loadingSpinner.style.display = loading ? 'inline-block' : 'none';
    }

    function showStatus(msg, type) {
        statusDiv.textContent = msg;
        statusDiv.className = `status ${type}`;
        statusDiv.style.display = 'block';
        if (type === 'success') {
            setTimeout(() => { statusDiv.style.display = 'none'; }, 6000);
        }
    }

    function showProgress(visible) {
        progressDiv.style.display = visible ? 'block' : 'none';
        if (!visible) updateProgress(0, '');
    }

    function updateProgress(pct, text) {
        progressFill.style.width = `${pct}%`;
        progressText.textContent = text;
    }
});
