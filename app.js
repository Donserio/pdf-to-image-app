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

    // --- State ---
    let currentPdf = null;
    let renderedPages = []; // Array to store {pageNum, canvas}

    // --- Event Listeners ---

    // 1. Drag & Drop interactions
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

    // 2. Browse Button interactions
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

            // Load the document using PDF.js
            const loadingTask = pdfjsLib.getDocument({ data: data });
            currentPdf = await loadingTask.promise;

            console.log(`PDF loaded. Pages: ${currentPdf.numPages}`);

            // Render all pages for preview
            await renderAllPages();

            // Show UI controls
            controlsSection.classList.remove('hidden');
            previewSection.classList.remove('hidden');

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

    // --- Export Logic ---
    convertBtn.addEventListener('click', async () => {
        if (renderedPages.length === 0) return;

        const format = formatSelect.value;
        const extension = format.split('/')[1]; // 'png', 'jpeg', or 'webp'

        progressContainer.classList.remove('hidden');
        updateProgress(0, 'Preparing zip file...');

        const zip = new JSZip();

        for (let i = 0; i < renderedPages.length; i++) {
            const { pageNum, canvas } = renderedPages[i];

            updateProgress(((i + 1) / renderedPages.length) * 100, `Converting page ${pageNum} to ${extension.toUpperCase()}...`);

            // Convert canvas to blob
            const blob = await new Promise(resolve => canvas.toBlob(resolve, format, 0.9)); // 0.9 quality for jpeg/webp

            // Add to zip
            zip.file(`page_${pageNum}.${extension}`, blob);
        }

        updateProgress(100, 'Zipping files... please wait.');

        // Generate and download zip
        const zipContent = await zip.generateAsync({ type: 'blob' });
        saveAs(zipContent, `converted_pages.zip`);

        setTimeout(() => {
            progressContainer.classList.add('hidden');
        }, 1500);
    });
});
