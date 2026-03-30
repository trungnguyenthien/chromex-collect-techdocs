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

    // Initialize Turndown converter for HTML to Markdown
    const turndownService = new TurndownService({
        headingStyle: 'atx',
        codeBlockStyle: 'fenced',
        emDelimiter: '*',
        strongDelimiter: '**'
    });

    // Add custom rules for better markdown conversion
    turndownService.addRule('removeScripts', {
        filter: ['script', 'style', 'nav', 'header', 'footer'],
        replacement: function() {
            return '';
        }
    });

    turndownService.addRule('cleanLinks', {
        filter: 'a',
        replacement: function(content, node) {
            const href = node.getAttribute('href');
            if (!href || href.startsWith('javascript:') || href.startsWith('#')) {
                return content;
            }
            return `[${content}](${href})`;
        }
    });

    form.addEventListener('submit', async function(e) {
        e.preventDefault();

        const documentTitle = document.getElementById('document-title').value.trim();
        const urlsText = document.getElementById('document-urls').value.trim();
        const contentSelector = document.getElementById('content-selector').value.trim();

        if (!documentTitle || !urlsText) {
            showStatus('Please fill in all required fields.', 'error');
            return;
        }

        const urls = urlsText.split('\n')
            .map(url => url.trim())
            .filter(url => url.length > 0);

        if (urls.length === 0) {
            showStatus('Please provide at least one valid URL.', 'error');
            return;
        }

        await startCollection({
            documentTitle,
            urls,
            contentSelector: contentSelector || null
        });
    });

    async function startCollection(data) {
        const { documentTitle, urls, contentSelector } = data;

        try {
            setLoading(true);
            showProgress(true);

            const processedResults = [];
            const total = urls.length;

            for (let i = 0; i < urls.length; i++) {
                const url = urls[i];
                const progress = Math.round(((i + 1) / total) * 100);
                updateProgress(progress, `Fetching [${i + 1}/${total}]: ${url}`);

                console.log(`[${i + 1}/${total}] Fetching: ${url}`);

                if (!url.trim()) {
                    console.warn(`[${i + 1}/${total}] Skipping empty URL`);
                    continue;
                }

                try {
                    const response = await fetch(url, {
                        method: 'GET',
                        mode: 'no-cors',
                        credentials: 'omit',
                        headers: {
                            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                            'Accept-Language': 'en-US,en;q=0.9'
                        }
                    });

                    const html = await response.text();
                    console.log(`[${i + 1}/${total}] Received HTML length: ${html.length}`);

                    if (response.type === 'opaque' || !html || html.trim() === '') {
                        console.warn(`[${i + 1}/${total}] Opaque or empty response for ${url}`);
                        processedResults.push({
                            title: `Error loading ${url}`,
                            content: `Server returned an opaque/empty response. This may be due to anti-bot protection (Cloudflare, etc.) or CORS restrictions. Try opening the page in a normal browser tab.`,
                            url: url,
                            error: true
                        });
                        continue;
                    }

                    const extracted = extractContentFromHtml(html, contentSelector, url);
                    console.log(`[${i + 1}/${total}] Extracted title: "${extracted.title}", content length: ${extracted.content.length}`);
                    processedResults.push(extracted);

                } catch (fetchError) {
                    console.error(`[${i + 1}/${total}] Fetch error for ${url}:`, fetchError);
                    processedResults.push({
                        title: `Error loading ${url}`,
                        content: `Failed to fetch: ${fetchError.message}`,
                        url: url,
                        error: true
                    });
                }
            }

            updateProgress(90, 'Converting to Markdown...');
            console.log(`Processing complete. ${processedResults.length} results collected.`);

            if (processedResults.length === 0) {
                throw new Error('No content could be collected from any of the provided URLs.');
            }

            const markdownContent = generateMarkdown(documentTitle, processedResults);
            downloadMarkdownFile(documentTitle, markdownContent);

            updateProgress(100, 'Done!');
            showStatus(`Successfully collected ${processedResults.length} pages!`, 'success');
            console.log('Collection complete. Markdown file downloaded.');

        } catch (error) {
            console.error('Collection error:', error);
            showStatus(`Error: ${error.message}`, 'error');
        } finally {
            setLoading(false);
            setTimeout(() => showProgress(false), 3000);
        }
    }

    function extractContentFromHtml(html, selector, url) {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');

            const title = doc.title || 'Untitled';
            console.log(`  [parse] Page title: "${title}"`);

            let content = '';
            if (selector) {
                const element = doc.querySelector(selector);
                if (element) {
                    content = element.innerHTML || '';
                    console.log(`  [parse] Found selector "${selector}", content length: ${content.length}`);
                } else {
                    content = tryFallbackSelectors(doc, selector);
                }
            } else {
                content = tryFallbackSelectors(doc, null);
            }

            return {
                title: title.trim(),
                content: cleanHtmlContent(content.trim()),
                url: url
            };
        } catch (error) {
            console.error(`  [parse] Error: ${error.message}`);
            return {
                title: 'Error',
                content: `Failed to extract content: ${error.message}`,
                url: url
            };
        }
    }

    function tryFallbackSelectors(doc, userSelector) {
        const fallbackSelectors = [
            'main',
            '[role="main"]',
            '.main-content',
            '.content',
            '.post-content',
            '.article-content',
            'article',
            '.entry-content',
            '#content',
            '.page-content'
        ];

        for (const sel of fallbackSelectors) {
            const element = doc.querySelector(sel);
            if (element) {
                const content = element.innerHTML || '';
                console.log(`  [parse] Fallback "${sel}" found, content length: ${content.length}`);
                return content;
            }
        }

        console.warn(`  [parse] No fallback selector matched. Using body.`);
        if (userSelector) {
            return `Content not found for selector: ${userSelector}. Tried fallback selectors but found no suitable content.`;
        }
        return doc.body ? (doc.body.innerHTML || '') : '';
    }

    function cleanHtmlContent(html) {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = html;

        const unwantedSelectors = [
            'script',
            'style',
            'nav',
            'header:not(.post-header):not(.article-header)',
            'footer:not(.post-footer):not(.article-footer)',
            '.advertisement',
            '.ads',
            '.social-sharing',
            '.comments',
            '.sidebar',
            '.navigation',
            '.breadcrumb'
        ];

        unwantedSelectors.forEach(sel => {
            const elements = tempDiv.querySelectorAll(sel);
            elements.forEach(el => el.remove());
        });

        return tempDiv.innerHTML.trim();
    }

    function generateMarkdown(documentTitle, results) {
        let markdown = `# ${documentTitle}\n\n`;
        markdown += `*Generated on ${new Date().toLocaleString()}*\n\n`;
        markdown += `---\n\n`;

        for (let i = 0; i < results.length; i++) {
            const result = results[i];

            markdown += `# ${result.title}\n\n`;

            if (result.error) {
                markdown += `*${result.content}*\n`;
            } else {
                try {
                    const markdownContent = turndownService.turndown(result.content);
                    markdown += markdownContent.trim();
                } catch (error) {
                    console.error(`Turndown error for "${result.title}":`, error);
                    markdown += `*Error converting content: ${error.message}*`;
                }
            }

            if (i < results.length - 1) {
                markdown += `\n\n---\n\n`;
            }
        }

        return markdown;
    }

    function downloadMarkdownFile(title, content) {
        const filename = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md`;
        const blob = new Blob([content], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function setLoading(loading) {
        collectBtn.disabled = loading;
        if (loading) {
            btnText.style.display = 'none';
            loadingSpinner.style.display = 'block';
        } else {
            btnText.style.display = 'block';
            loadingSpinner.style.display = 'none';
        }
    }

    function showStatus(message, type) {
        statusDiv.textContent = message;
        statusDiv.className = `status ${type}`;
        statusDiv.style.display = 'block';

        if (type === 'success') {
            setTimeout(() => {
                statusDiv.style.display = 'none';
            }, 5000);
        }
    }

    function showProgress(visible) {
        progressDiv.style.display = visible ? 'block' : 'none';
        if (!visible) {
            updateProgress(0, '');
        }
    }

    function updateProgress(percent, text) {
        progressFill.style.width = `${percent}%`;
        progressText.textContent = text;
    }

    // Add sample data button for testing
    addSampleDataButton();

    function addSampleDataButton() {
        const sampleBtn = document.createElement('button');
        sampleBtn.type = 'button';
        sampleBtn.textContent = '📝 Fill Sample Data';
        sampleBtn.style.cssText = `
            background: #6c757d;
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-size: 12px;
            cursor: pointer;
            margin-left: 16px;
        `;

        sampleBtn.addEventListener('click', function() {
            document.getElementById('document-title').value = 'Sample Tech Documentation';
            document.getElementById('document-urls').value = 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API\nhttps://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise';
            document.getElementById('content-selector').value = '.main-page-content';
        });

        document.querySelector('.form-actions').appendChild(sampleBtn);
    }
});
