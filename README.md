# Tech Docs Collector - Chrome Extension v3

A Chrome extension that helps you collect content from multiple web pages and merge them into a single markdown document.

## Features

- 🚀 **Easy Collection**: Enter multiple URLs and collect content automatically
- 🎯 **Smart Content Selection**: Use CSS selectors to extract specific parts of pages
- 📝 **Markdown Conversion**: Automatically converts HTML content to clean markdown format
- 💾 **Automatic Download**: Generates and downloads the compiled document
- 🔧 **Flexible Selectors**: Supports custom CSS selectors with smart fallbacks

## Installation

1. **Download or Clone** this repository to your local machine
2. **Open Chrome** and go to `chrome://extensions/`
3. **Enable Developer Mode** (toggle in the top right corner)
4. **Click "Load unpacked"** and select the extension folder
5. **The extension icon** should appear in your Chrome toolbar

## How to Use

1. **Click the extension icon** in Chrome toolbar
2. **Fill in the form**:
   - **Document Title**: Name for your compiled document
   - **Document URLs**: Enter URLs (one per line) of pages to collect
   - **Content Selector**: CSS selector to extract specific content (optional)
3. **Click "Collect Content"** and wait for processing
4. **Download** the generated markdown file automatically

## Content Selectors

The extension supports CSS selectors to target specific content:

### Common Examples:
- `.main-content` - Elements with class "main-content"
- `#article` - Element with ID "article" 
- `.post-body` - Elements with class "post-body"
- `main` - Main content element
- `article` - Article elements
- `.content` - Elements with class "content"

### If no selector is provided:
The extension will automatically try common content selectors:
- `main`
- `[role="main"]`
- `.main-content`
- `.content`
- `.post-content`
- `article`
- And more...

## Output Format

The generated markdown file follows this structure:

```markdown
# {Document Title}

*Generated on {Date and Time}*

---

# {Page Title 1}
{Converted content from page 1}

---

# {Page Title 2}
{Converted content from page 2}

---

# {Page Title 3}
{Converted content from page 3}
```

## Example Usage

### Collecting Technical Documentation
```
Document Title: React Hooks Guide
URLs:
https://reactjs.org/docs/hooks-intro.html
https://reactjs.org/docs/hooks-state.html
https://reactjs.org/docs/hooks-effect.html

Content Selector: .main-container
```

### Collecting Blog Posts
```
Document Title: Web Development Best Practices
URLs:
https://blog.example.com/clean-code
https://blog.example.com/performance-tips
https://blog.example.com/security-basics

Content Selector: .post-content
```

## Technical Details

### Extension Architecture
- **Manifest V3**: Latest Chrome extension format
- **Service Worker**: Background script for tab management
- **Content Scripts**: Extract content from web pages
- **Local Web Page**: User interface for configuration

### Dependencies
- **Turndown.js**: HTML to Markdown conversion library (loaded from CDN)

### Permissions
- `activeTab`: Access to currently active tab
- `tabs`: Create and manage browser tabs
- `scripting`: Execute scripts on web pages
- `host_permissions`: Access to all HTTP/HTTPS sites

## Files Structure

```
/
├── manifest.json          # Extension configuration
├── background.js          # Background service worker
├── collector.html         # Main interface page
├── collector.css          # Styling for interface
├── collector.js           # Interface logic and processing
├── content.js             # Content extraction script
└── README.md              # This documentation
```

## Troubleshooting

### Common Issues

1. **Content not extracted**
   - Try different CSS selectors
   - Check if the target site blocks automation
   - Look for dynamic content that loads after page load

2. **Extension not working**
   - Ensure Developer Mode is enabled
   - Check Chrome Console for errors
   - Reload the extension

3. **Empty markdown file**
   - Verify URLs are accessible
   - Check content selector validity
   - Try without content selector first

### Browser Console
Check the browser console (F12) for error messages and debugging information.

## Development

### Testing the Extension
1. Load the extension in Developer Mode
2. Use the "Fill Sample Data" button for quick testing
3. Check background script logs in `chrome://extensions/`

### Modifying the Extension
- Edit files and reload the extension
- Test with different websites and selectors
- Check console for debugging information

## Privacy & Security

- **No data collection**: Extension doesn't send data to external servers
- **Local processing**: All content processing happens locally
- **Temporary access**: Only accesses pages during collection process
- **Clean up**: Automatically closes tabs after processing

## License

This project is open source and available under the MIT License.

## Contributing

Feel free to contribute improvements, bug fixes, or new features!

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

---

*Happy collecting! 📚*