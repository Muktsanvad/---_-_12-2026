
import * as pdfjsLib from "./pdf.mjs";

// PDF.js worker configuration
pdfjsLib.GlobalWorkerOptions.workerSrc = "./pdf.worker.mjs";

// PDF file location
const PDF_URL = "./newspaper.pdf";

// HTML elements
const canvas = document.getElementById("pageCanvas");
const ctx = canvas.getContext("2d");

const pageStatus = document.getElementById("pageStatus");
const pageInput = document.getElementById("pageInput");
const totalPages = document.getElementById("totalPages");

const loading = document.getElementById("loading");
const errorBox = document.getElementById("error");

const pageWrap = document.getElementById("pageWrap");
const stage = document.getElementById("stage");
let arrowHideTimer;

function showNavigationArrows() {
  stage.classList.add("show-arrows");

  clearTimeout(arrowHideTimer);

  arrowHideTimer = setTimeout(() => {
    stage.classList.remove("show-arrows");
  }, 2500);
}
let pdf = null;
let currentPage = 1;
let zoomLevel = 1;
let renderTask = null;
let renderToken = 0;

// Current year
document.getElementById("year").textContent =
  new Date().getFullYear();

// Update page controls
function updateControls() {
  if (!pdf) return;

  pageInput.value = currentPage;
  pageInput.max = pdf.numPages;

  totalPages.textContent = `/ ${pdf.numPages}`;

  pageStatus.textContent =
    `पेज ${currentPage} / ${pdf.numPages}`;

  document.getElementById("prevBtn").disabled =
    currentPage <= 1;

  document.getElementById("prevSmall").disabled =
    currentPage <= 1;

  document.getElementById("firstBtn").disabled =
    currentPage <= 1;

  document.getElementById("nextBtn").disabled =
    currentPage >= pdf.numPages;

  document.getElementById("nextSmall").disabled =
    currentPage >= pdf.numPages;

  document.getElementById("lastBtn").disabled =
    currentPage >= pdf.numPages;
}

// Render PDF page
async function renderPage(pageNumber) {
  if (!pdf) return;

  currentPage = Math.max(
    1,
    Math.min(pdf.numPages, pageNumber)
  );

  updateControls();

  const token = ++renderToken;

  if (renderTask) {
    try {
      renderTask.cancel();
    } catch (e) {}
  }

  try {
    const page = await pdf.getPage(currentPage);

    if (token !== renderToken) return;

    const baseViewport = page.getViewport({
      scale: 1
    });

    const availableWidth = Math.max(
  200,
  pageWrap.clientWidth || (stage.clientWidth - 90)
);

   const fitScale = Math.min(
  availableWidth / baseViewport.width,
  1.5
);

const scale = fitScale * zoomLevel;

    const viewport = page.getViewport({
      scale: scale
    });

  const dpr = Math.min(
  Math.max(window.devicePixelRatio || 1, 1.5),
  zoomLevel > 1 ? 2 : 1.5
);
canvas.width = Math.floor(viewport.width * dpr);
canvas.height = Math.floor(viewport.height * dpr);

canvas.style.width = `${viewport.width}px`;
canvas.style.height = "auto";

renderTask = page.render({
  canvasContext: ctx,
  viewport: viewport,
  transform: [dpr, 0, 0, dpr, 0, 0]
});
    await renderTask.promise;

    if (token !== renderToken) return;

    loading.hidden = true;
    errorBox.hidden = true;
    canvas.hidden = false;

    document.getElementById("zoomLabel").textContent =
      `${Math.round(scale * 100)}%`;

    updateControls();

  } catch (error) {
    if (error.name !== "RenderingCancelledException") {
      console.error("Page rendering error:", error);
      showError("पेज दिखाने में समस्या आई।");
    }
  }
}

// Error display
function showError(message) {
  loading.hidden = true;
  canvas.hidden = true;
  errorBox.hidden = false;

  const p = errorBox.querySelector("p");
  if (p) p.textContent = message;

  pageStatus.textContent = "PDF लोड नहीं हुई";
}

// Page navigation
function nextPage() {
  if (pdf && currentPage < pdf.numPages) {
    renderPage(currentPage + 1);
  }
}

function previousPage() {
  if (pdf && currentPage > 1) {
    renderPage(currentPage - 1);
  }
}

// Navigation buttons
document.getElementById("nextBtn")
  .addEventListener("click", nextPage);

document.getElementById("nextSmall")
  .addEventListener("click", nextPage);

document.getElementById("prevBtn")
  .addEventListener("click", previousPage);

document.getElementById("prevSmall")
  .addEventListener("click", previousPage);

document.getElementById("firstBtn")
  .addEventListener("click", () => renderPage(1));

document.getElementById("lastBtn")
  .addEventListener("click", () => {
    if (pdf) renderPage(pdf.numPages);
  });

// Direct page number
pageInput.addEventListener("change", () => {
  const number = Number(pageInput.value);

  if (pdf && Number.isFinite(number)) {
    renderPage(number);
  }
});

// Fullscreen
document.getElementById("fullscreenBtn")
  .addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) {
        await document.querySelector(".reader")
          .requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.error(error);
    }
  });


// Mobile Swipe and Pinch-to-Zoom

let touchStartX = null;
let touchStartY = null;

let lastTouchX = 0;
let lastTouchY = 0;

let pinchStartDistance = 0;
let pinchStartZoom = 1;
let isPinching = false;

function getTouchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

// Touch Start
stage.addEventListener("touchstart", (event) => {
showNavigationArrows();
  if (event.touches.length === 2) {
    isPinching = true;

    pinchStartDistance = getTouchDistance(event.touches);
    pinchStartZoom = zoomLevel;

    touchStartX = null;
    touchStartY = null;
    return;
  }

  if (event.touches.length === 1 && !isPinching) {
    const touch = event.touches[0];

    touchStartX = touch.clientX;
    touchStartY = touch.clientY;

    lastTouchX = touch.clientX;
    lastTouchY = touch.clientY;
  }

}, { passive: false });


// Touch Move
stage.addEventListener("touchmove", (event) => {

  // Two finger pinch
  if (event.touches.length === 2 && isPinching) {
    event.preventDefault();

    const currentDistance = getTouchDistance(event.touches);

    if (pinchStartDistance > 0) {
      const ratio = currentDistance / pinchStartDistance;

      zoomLevel = Math.max(
        1,
        Math.min(3, pinchStartZoom * ratio)
      );

      document.getElementById("zoomValue").textContent =
        Math.round(zoomLevel * 100) + "%";
    }

    return;
  }

  // One finger pan when zoomed
  if (event.touches.length === 1 && zoomLevel > 1) {
    event.preventDefault();

    const touch = event.touches[0];

    const dx = touch.clientX - lastTouchX;
    const dy = touch.clientY - lastTouchY;

    pageWrap.scrollLeft -= dx;
    pageWrap.scrollTop -= dy;

    lastTouchX = touch.clientX;
    lastTouchY = touch.clientY;

  }

}, { passive: false });


// Touch End
stage.addEventListener("touchend", (event) => {

  if (isPinching) {
    if (event.touches.length === 0) {
      isPinching = false;
      pinchStartDistance = 0;

      renderPage(currentPage);
      updateZoomDisplay();
    }
    return;
  }

  // No page swipe when zoomed
  if (zoomLevel > 1) {
    touchStartX = null;
    touchStartY = null;
    return;
  }

  if (touchStartX === null || touchStartY === null) return;

  const touch = event.changedTouches[0];

  const dx = touch.clientX - touchStartX;
  const dy = touch.clientY - touchStartY;

  // Horizontal swipe only
  if (
    Math.abs(dx) > 60 &&
    Math.abs(dx) > Math.abs(dy) * 1.3
  ) {
    if (dx < 0) {
      nextPage();
    } else {
      previousPage();
    }
  }

  touchStartX = null;
  touchStartY = null;

}, { passive: true });


// Touch Cancel
stage.addEventListener("touchcancel", () => {
  isPinching = false;
  pinchStartDistance = 0;
  touchStartX = null;
  touchStartY = null;
}, { passive: true });

// Responsive rendering
window.addEventListener("resize", () => {
  if (pdf) renderPage(currentPage);
});

function updateZoomDisplay() {
  document.getElementById("zoomValue").textContent =
    Math.round(zoomLevel * 100) + "%";
}

document.getElementById("zoomIn").addEventListener("click", () => {
  if (zoomLevel < 3) {
    zoomLevel = Math.min(zoomLevel + 0.25, 3);
    updateZoomDisplay();
    renderPage(currentPage);
  }
});

document.getElementById("zoomOut").addEventListener("click", () => {
  if (zoomLevel > 1) {
    zoomLevel = Math.max(zoomLevel - 0.25, 1);
    updateZoomDisplay();
    renderPage(currentPage);
  }
});

document.getElementById("zoomReset").addEventListener("click", () => {
  zoomLevel = 1;
  updateZoomDisplay();
  renderPage(currentPage);
});

// Load newspaper PDF
async function loadNewspaper() {
  try {
    loading.hidden = false;
    errorBox.hidden = true;

    pageStatus.textContent =
      "अखबार लोड हो रहा है…";

    const loadingTask = pdfjsLib.getDocument({
  url: PDF_URL,
  rangeChunkSize: 65536,
  disableStream: false,
  disableAutoFetch: false
});
    pdf = await loadingTask.promise;

    currentPage = 1;

    updateControls();

    await renderPage(1);

    console.log(
      "Mukt Sanvad PDF loaded successfully:",
      pdf.numPages,
      "pages"
    );

  } catch (error) {
    console.error("PDF loading error:", error);

    showError(
      "PDF लोड नहीं हुई। newspaper.pdf और PDF.js फाइलों की जाँच करें।"
    );
  }
}

// Start application
loadNewspaper();
