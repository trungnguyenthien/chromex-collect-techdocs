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

        // Start collection process
        await startCollection({
            documentTitle,
            urls,
            contentSelector: contentSelector || null
        });
    });

    async function startCollection(data) {
        try {
            setLoading(true);
            showProgress(true);
            updateProgress(0, `Starting collection of ${data.urls.length} URLs...`);
            
            // Send message to background script
            const response = await new Promise((resolve, reject) => {
                chrome.runtime.sendMessage({
                    action: 'collectContent',
                    data: data
                }, (response) => {
                    if (chrome.runtime.lastError) {
                        reject(new Error(chrome.runtime.lastError.message));
                    } else {
                        resolve(response);
                    }
                });
            });

            if (response.success) {
                updateProgress(100, 'Collection completed successfully!');
                await processCollectedData(response.data);
                showStatus('Content collected and file generated successfully! 🎉', 'success');
            } else {
                throw new Error(response.error || 'Unknown error occurred');
            }
        } catch (error) {
            console.error('Collection error:', error);
            showStatus(`Error: ${error.message}`, 'error');
        } finally {
            setLoading(false);
            setTimeout(() => showProgress(false), 2000);
        }
    }

    async function processCollectedData(data) {
        const { documentTitle, results } = data;
        
        if (!results || results.length === 0) {
            throw new Error('No content was collected from the provided URLs');
        }

        // Convert collected content to markdown format
        const markdownContent = generateMarkdown(documentTitle, results);
        
        // Generate and download the file
        downloadMarkdownFile(documentTitle, markdownContent);
    }

    function generateMarkdown(documentTitle, results) {
        let markdown = `# ${documentTitle}\n\n`;
        markdown += `*Generated on ${new Date().toLocaleString()}*\n\n`;
        markdown += `---\n\n`;

        for (let i = 0; i < results.length; i++) {
            const result = results[i];
            
            // Add part title
            markdown += `# ${result.title}\n\n`;
            
            // Convert HTML content to markdown
            try {
                const markdownContent = turndownService.turndown(result.content);
                markdown += markdownContent.trim();
            } catch (error) {
                console.error('Error converting HTML to markdown:', error);
                markdown += `*Error converting content: ${error.message}*`;
            }
            
            // Add separator between sections (except for the last one)
            if (i < results.length - 1) {
                markdown += `\n\n---\n\n`;
            }
        }

        return markdown;
    }

    function downloadMarkdownFile(title, content) {
        // Clean the title for use as filename
        const filename = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md`;
        
        // Create blob and download
        const blob = new Blob([content], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        // Clean up the URL object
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
        
        // Auto-hide success messages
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

    // Add some sample data for testing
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
            document.getElementById('document-urls').value = 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API\nhttps://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise\nhttps://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API';
            document.getElementById('content-selector').value = '.main-page-content';
        });
        
        document.querySelector('.form-actions').appendChild(sampleBtn);
    }
});