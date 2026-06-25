document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const browseBtn = document.getElementById('browse-btn');
    const controlsSection = document.getElementById('controls-section');
    const previewSection = document.getElementById('preview-section');
    const previewGrid = document.getElementById('preview-grid');
    const convertBtn = document.getElementById('convert-btn');
    const formatSelect = document.getElementById('format-select');
    const progressContainer = document.getElementById('progress-container');
    const progressBar = document.getElementById('progress-bar');
    const progressText = document.getElementById('progress-text');

    // New DOM Elements for PDF to Markdown
    const tabImage = document.getElementById('tab-image');
    const tabMarkdown = document.getElementById('tab-markdown');
    const imageControls = document.getElementById('image-controls');
    const markdownControls = document.getElementById('markdown-controls');
    const convertMdBtn = document.getElementById('convert-md-btn');
    const mdCombine = document.getElementById('md-combine');
    const mdDividers = document.getElementById('md-dividers');
    const markdownPreviewContainer = document.getElementById('markdown-preview-container');
    const markdownText = document.getElementById('markdown-text');
    const copyMdBtn = document.getElementById('copy-md-btn');
    const downloadMdBtn = document.getElementById('download-md-btn');

    // Rename box element
    const outputNameInput = document.getElementById('output-name-input');

    // --- State ---
    let currentPdf = null;
    let renderedPages = []; // Array to store {pageNum, canvas}
    let currentMode = 'image'; // 'image' or 'markdown'
    let extractedMarkdown = '';
    let originalFileName = 'document';

    // --- Event Listeners ---

    // 1. Mode Tabs Switching
    tabImage.addEventListener('click', () => switchMode('image'));
    tabMarkdown.addEventListener('click', () => switchMode('markdown'));

    function switchMode(mode) {
        currentMode = mode;
        if (mode === 'image') {
            tabImage.classList.add('active');
            tabMarkdown.classList.remove('active');
            imageControls.classList.remove('hidden');
            markdownControls.classList.add('hidden');
            
            // Show image preview grid, hide markdown preview
            previewGrid.classList.remove('hidden');
            markdownPreviewContainer.classList.add('hidden');
        } else {
            tabImage.classList.remove('active');
            tabMarkdown.classList.add('active');
            imageControls.classList.add('hidden');
            markdownControls.classList.remove('hidden');
            
            // Hide image preview grid, show markdown preview (if extracted)
            previewGrid.classList.add('hidden');
            if (extractedMarkdown) {
                markdownPreviewContainer.classList.remove('hidden');
            } else {
                markdownPreviewContainer.classList.add('hidden');
            }
        }
    }

    // 2. Drag & Drop interactions
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.add('dragover'), false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'), false);
    });

    dropZone.addEventListener('drop', handleDrop, false);

    function handleDrop(e) {
        const dt = e.dataTransfer;
        const files = dt.files;
        handleFiles(files);
    }

    // 3. Browse Button interactions
    browseBtn.addEventListener('click', () => {
        fileInput.click();
    });

    fileInput.addEventListener('change', function () {
        handleFiles(this.files);
    });

    // --- Core File Handling ---
    function handleFiles(files) {
        if (files.length === 0) return;

        const file = files[0];
        if (file.type !== 'application/pdf') {
            alert('Please select a valid PDF document.');
            return;
        }

        // Inherit and display filename without its extension
        originalFileName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
        outputNameInput.value = originalFileName;

        const fileReader = new FileReader();
        fileReader.onload = function (e) {
            const typedarray = new Uint8Array(e.target.result);
            loadPDF(typedarray);
        };
        fileReader.readAsArrayBuffer(file);
    }

    // --- PDF Loading & Rendering ---
    async function loadPDF(data) {
        try {
            // Show loading state if needed
            controlsSection.classList.add('hidden');
            previewSection.classList.add('hidden');
            previewGrid.innerHTML = '';
            renderedPages = [];
            extractedMarkdown = '';
            markdownText.textContent = '';
            markdownPreviewContainer.classList.add('hidden');

            // Load the document using PDF.js
            const loadingTask = pdfjsLib.getDocument({ data: data });
            currentPdf = await loadingTask.promise;

            console.log(`PDF loaded. Pages: ${currentPdf.numPages}`);

            // Render all pages for preview
            await renderAllPages();

            // Show UI controls
            controlsSection.classList.remove('hidden');
            previewSection.classList.remove('hidden');

            // Reset view to active mode
            switchMode(currentMode);

        } catch (error) {
            console.error('Error loading PDF:', error);
            alert('An error occurred while loading the PDF.');
        }
    }

    async function renderAllPages() {
        progressContainer.classList.remove('hidden');

        for (let i = 1; i <= currentPdf.numPages; i++) {
            updateProgress((i / currentPdf.numPages) * 100, `Rendering page ${i} of ${currentPdf.numPages}...`);
            await renderPage(i);
        }

        setTimeout(() => {
            progressContainer.classList.add('hidden');
        }, 500);
    }

    async function renderPage(pageNum) {
        const page = await currentPdf.getPage(pageNum);

        // Use a higher scale for better image quality (you can make this configurable later)
        const scale = 2.0;
        const viewport = page.getViewport({ scale: scale });

        // Prepare canvas using PDF page dimensions
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        // Render PDF page into canvas context
        const renderContext = {
            canvasContext: context,
            viewport: viewport
        };

        await page.render(renderContext).promise;

        // Store canvas for later conversion
        renderedPages.push({ pageNum, canvas });

        // Add to DOM
        const wrapper = document.createElement('div');
        wrapper.className = 'canvas-wrapper';

        // Clone canvas for display so we can scale it down via CSS without losing the high-res original
        const displayCanvas = document.createElement('canvas');
        displayCanvas.width = canvas.width;
        displayCanvas.height = canvas.height;
        displayCanvas.getContext('2d').drawImage(canvas, 0, 0);

        const label = document.createElement('div');
        label.className = 'page-label';
        label.innerText = `Page ${pageNum}`;

        wrapper.appendChild(displayCanvas);
        wrapper.appendChild(label);
        previewGrid.appendChild(wrapper);
    }

    function updateProgress(percent, text) {
        progressBar.style.width = `${percent}%`;
        progressText.innerText = text;
    }

    // --- Image Export Logic ---
    convertBtn.addEventListener('click', async () => {
        if (renderedPages.length === 0) return;

        const format = formatSelect.value;
        const extension = format.split('/')[1]; // 'png', 'jpeg', or 'webp'
        const outputName = outputNameInput.value.trim() || originalFileName || 'converted_pages';

        progressContainer.classList.remove('hidden');
        updateProgress(0, 'Preparing zip file...');

        const zip = new JSZip();

        for (let i = 0; i < renderedPages.length; i++) {
            const { pageNum, canvas } = renderedPages[i];

            updateProgress(((i + 1) / renderedPages.length) * 100, `Converting page ${pageNum} to ${extension.toUpperCase()}...`);

            // Convert canvas to blob
            const blob = await new Promise(resolve => canvas.toBlob(resolve, format, 0.9)); // 0.9 quality for jpeg/webp

            // Add to zip
            zip.file(`${outputName}_page_${pageNum}.${extension}`, blob);
        }

        updateProgress(100, 'Zipping files... please wait.');

        // Generate and download zip
        const zipContent = await zip.generateAsync({ type: 'blob' });
        saveAs(zipContent, `${outputName}.zip`);

        setTimeout(() => {
            progressContainer.classList.add('hidden');
        }, 1500);
    });

    // --- Markdown Conversion Logic ---
    convertMdBtn.addEventListener('click', async () => {
        if (!currentPdf) return;

        const addDividers = mdDividers.checked;

        progressContainer.classList.remove('hidden');
        updateProgress(0, 'Extracting text from PDF...');

        let combinedMarkdown = '';

        for (let i = 1; i <= currentPdf.numPages; i++) {
            updateProgress((i / currentPdf.numPages) * 100, `Extracting page ${i} of ${currentPdf.numPages}...`);

            const page = await currentPdf.getPage(i);
            const textContent = await page.getTextContent();

            // Sort text items top-to-bottom, then left-to-right
            const sortedItems = [...textContent.items].sort((a, b) => {
                const yDiff = b.transform[5] - a.transform[5];
                if (Math.abs(yDiff) > 5) {
                    return yDiff;
                }
                return a.transform[4] - b.transform[4];
            });

            let pageText = '';
            let lastY = null;
            let lastX = null;
            let lastWidth = null;

            for (const item of sortedItems) {
                if (item.str.trim() === '') continue;

                const currentX = item.transform[4];
                const currentY = item.transform[5];

                if (lastY !== null) {
                    const yDiff = lastY - currentY;
                    if (yDiff > 12) {
                        pageText += '\n\n';
                    } else if (yDiff > 5) {
                        pageText += '\n';
                    } else {
                        const gap = currentX - (lastX + lastWidth);
                        if (gap > 3 && !pageText.endsWith(' ') && !item.str.startsWith(' ')) {
                            pageText += ' ';
                        }
                    }
                }

                pageText += item.str;
                lastY = currentY;
                lastX = currentX;
                lastWidth = item.width;
            }

            let pageMd = '';
            if (addDividers) {
                pageMd += `## Page ${i}\n\n`;
            }
            pageMd += pageText.trim() + '\n\n';

            combinedMarkdown += pageMd;
        }

        extractedMarkdown = combinedMarkdown.trim();

        updateProgress(100, 'Markdown extraction complete!');
        setTimeout(() => {
            progressContainer.classList.add('hidden');
        }, 800);

        // Populate Markdown preview UI
        markdownText.textContent = extractedMarkdown;
        markdownPreviewContainer.classList.remove('hidden');

        // Scroll to preview
        markdownPreviewContainer.scrollIntoView({ behavior: 'smooth' });
    });

    // Copy Markdown to Clipboard
    copyMdBtn.addEventListener('click', () => {
        if (!extractedMarkdown) return;

        navigator.clipboard.writeText(extractedMarkdown)
            .then(() => {
                const originalText = copyMdBtn.innerHTML;
                copyMdBtn.innerHTML = `
                    <svg viewBox="0 0 24 24" class="btn-icon"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill="currentColor"/></svg>
                    Copied!
                `;
                const originalBg = copyMdBtn.style.backgroundColor;
                copyMdBtn.style.backgroundColor = 'var(--success-color)';

                setTimeout(() => {
                    copyMdBtn.innerHTML = originalText;
                    copyMdBtn.style.backgroundColor = originalBg;
                }, 2000);
            })
            .catch(err => {
                console.error('Failed to copy text: ', err);
                alert('Failed to copy to clipboard.');
            });
    });

    // Download Markdown File(s)
    downloadMdBtn.addEventListener('click', async () => {
        if (!extractedMarkdown) return;

        const combine = mdCombine.checked;
        const addDividers = mdDividers.checked;
        const outputName = outputNameInput.value.trim() || originalFileName || 'converted_document';

        if (combine) {
            // Download as a single .md file
            const blob = new Blob([extractedMarkdown], { type: 'text/markdown;charset=utf-8' });
            saveAs(blob, `${outputName}.md`);
        } else {
            // Download as a ZIP of individual .md files
            progressContainer.classList.remove('hidden');
            updateProgress(0, 'Creating ZIP archive...');

            const zip = new JSZip();

            for (let i = 1; i <= currentPdf.numPages; i++) {
                updateProgress((i / currentPdf.numPages) * 100, `Packaging page ${i}...`);

                const page = await currentPdf.getPage(i);
                const textContent = await page.getTextContent();

                const sortedItems = [...textContent.items].sort((a, b) => {
                    const yDiff = b.transform[5] - a.transform[5];
                    if (Math.abs(yDiff) > 5) return yDiff;
                    return a.transform[4] - b.transform[4];
                });

                let pageText = '';
                let lastY = null;
                let lastX = null;
                let lastWidth = null;

                for (const item of sortedItems) {
                    if (item.str.trim() === '') continue;
                    const currentX = item.transform[4];
                    const currentY = item.transform[5];

                    if (lastY !== null) {
                        const yDiff = lastY - currentY;
                        if (yDiff > 12) {
                            pageText += '\n\n';
                        } else if (yDiff > 5) {
                            pageText += '\n';
                        } else {
                            const gap = currentX - (lastX + lastWidth);
                            if (gap > 3 && !pageText.endsWith(' ') && !item.str.startsWith(' ')) {
                                pageText += ' ';
                            }
                        }
                    }
                    pageText += item.str;
                    lastY = currentY;
                    lastX = currentX;
                    lastWidth = item.width;
                }

                let pageMd = '';
                if (addDividers) {
                    pageMd += `## Page ${i}\n\n`;
                }
                pageMd += pageText.trim() + '\n';
                zip.file(`${outputName}_page_${i}.md`, pageMd);
            }

            updateProgress(100, 'Zipping files...');
            const zipContent = await zip.generateAsync({ type: 'blob' });
            saveAs(zipContent, `${outputName}_md.zip`);

            setTimeout(() => {
                progressContainer.classList.add('hidden');
            }, 800);
        }
    });
});
