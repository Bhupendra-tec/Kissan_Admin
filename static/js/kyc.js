
/* =========================================================
   KISAN ADMIN — KYC MANAGEMENT
   Live data: Flask API + Firebase Firestore
   Review decisions: Secure backend transaction
   ========================================================= */


/* =========================================================
   1. DEMO DATA
   ========================================================= */

let applicants = [];
let reviewInProgress = false;

function createAvatarDataUri(name) {
  const initials = String(name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("") || "U";

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96">
      <rect width="96" height="96" rx="48" fill="#e8f1eb"/>
      <text x="48" y="55" text-anchor="middle"
        font-family="Arial" font-size="30"
        font-weight="600" fill="#157a3c">${initials}</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function formatSubmissionDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

async function loadKYCApplications() {
  try {
    const response = await fetch("/api/admin/kyc", {
      method: "GET",
      headers: {
        "Accept": "application/json"
      },
      credentials: "same-origin"
    });

    if (!response.ok) {
      throw new Error(`Server returned HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!data.success || !Array.isArray(data.applications)) {
      throw new Error(data.message || "Invalid KYC API response.");
    }

    applicants = data.applications.map(item => {
      const name = item.name || "Unknown User";

      return {
        id: item.id,
        uid: item.uid,
        name,
        email: item.email || "",
        role: item.role || "Unknown",
        status: item.status || "Pending",
        phone: item.phone || "",
        address: item.address || "",
        submitted: formatSubmissionDate(item.submitted),
        avatar: createAvatarDataUri(name),
        rejectionReason: item.rejectionReason || "",
        documents: Array.isArray(item.documents)
          ? item.documents.map(document => ({
              name: document.name || document.documentKey || "Document",
              documentKey: document.documentKey || "",
              fileName: document.fileName || "",
              format: document.format || "",
              fileSize: Number(document.fileSize) || 0,
              mimeType: document.mimeType || "",
              resourceType: document.resourceType || "",
              assetType: document.assetType || ""
            }))
          : []
      };
    });

    filteredApplicants = [...applicants];

    console.log(
      `Loaded ${applicants.length} real KYC applications from Flask.`
    );

  } catch (error) {
    console.error("KYC application loading failed:", error);

    applicants = [];
    filteredApplicants = [];

    showToast("Could not load KYC applications. Please refresh.");
  }
}


/* =========================================================
   2. DOM ELEMENT HELPERS
   ========================================================= */

const getElement = id => document.getElementById(id);

const tableBody = getElement("kycTableBody");
const searchInput = getElement("searchInput");
const roleFilter = getElement("roleFilter");
const statusFilter = getElement("statusFilter");
const showingCount = getElement("showingCount");

const detailAvatar = getElement("detailAvatar");
const detailName = getElement("detailName");
const detailEmail = getElement("detailEmail");
const detailUid = getElement("detailUid");
const detailRole = getElement("detailRole");
const detailStatus = getElement("detailStatus");

const documentList = getElement("documentList");
const informationList = getElement("informationList");

const rejectReason = getElement("rejectReason");
const rejectionField = getElement("rejectionField");
const detailsPanel = getElement("detailsPanel");

const emptyState = getElement("emptyState");
const pageInfo = getElement("pageInfo");
const prevPage = getElement("prevPage");
const nextPage = getElement("nextPage");


/* =========================================================
   3. STATE
   ========================================================= */

let selectedApplicantId = null;

let currentPage = 1;

const pageSize = 5;

let filteredApplicants = [...applicants];


/* =========================================================
   4. GENERAL HELPERS
   ========================================================= */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}


function getSelectedApplicant() {
  return applicants.find(
    applicant => applicant.id === selectedApplicantId
  );
}


function getRoleClass(role) {
  return String(role ?? "")
    .toLowerCase()
    .replace(/\s*\/\s*/g, "-")
    .replace(/\s+/g, "-");
}


function showToast(message) {
  const toast = getElement("toast");

  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timeout);

  showToast.timeout = setTimeout(() => {
    toast.classList.remove("show");
  }, 2600);
}


function setText(id, value) {
  const element = getElement(id);

  if (element) {
    element.textContent = value;
  }
}


/* =========================================================
   5. STATUS COUNTERS
   ========================================================= */

function updateCounters() {
  const total = applicants.length;

  const pending = applicants.filter(
    applicant => applicant.status === "Pending"
  ).length;

  const approved = applicants.filter(
    applicant => applicant.status === "Approved"
  ).length;

  const rejected = applicants.filter(
    applicant => applicant.status === "Rejected"
  ).length;

  setText("totalCount", total);
  setText("pendingCount", pending);
  setText("approvedCount", approved);
  setText("rejectedCount", rejected);

  // Shared sidebar pending counter
  setText("pendingNavCount", pending);
}


/* =========================================================
   6. RENDER APPLICATION TABLE
   ========================================================= */

function renderTable() {
  if (!tableBody) return;

  const start = (currentPage - 1) * pageSize;

  const pageItems = filteredApplicants.slice(
    start,
    start + pageSize
  );

  tableBody.innerHTML = "";

  pageItems.forEach(applicant => {
    const row = document.createElement("tr");

    if (applicant.id === selectedApplicantId) {
      row.classList.add("selected");
    }

    const roleClass = getRoleClass(applicant.role);

    row.innerHTML = `
      <td>
        <div class="applicant-cell">
          <img
            src="${escapeHTML(applicant.avatar)}"
            alt=""
            loading="lazy"
          >

          <div>
            <strong>${escapeHTML(applicant.name)}</strong>
            <small>${escapeHTML(applicant.email)}</small>
          </div>
        </div>
      </td>

      <td>
        <span class="role-badge ${escapeHTML(roleClass)}">
          ${escapeHTML(applicant.role)}
        </span>
      </td>

      <td>
        <span class="doc-count">
          ▤ ${applicant.documents.length} files
        </span>
      </td>

      <td>
        ${escapeHTML(applicant.submitted)}
      </td>

      <td>
        <span class="status-pill ${applicant.status.toLowerCase()}">
          ${escapeHTML(applicant.status)}
        </span>
      </td>

      <td>
        <button class="view-btn" type="button">
          View
        </button>
      </td>
    `;

    row.addEventListener("click", () => {
      selectApplicant(applicant.id);
    });

    row.querySelector(".view-btn").addEventListener("click", event => {
      event.stopPropagation();
      selectApplicant(applicant.id);
    });

    tableBody.appendChild(row);
  });

  const totalPages = Math.max(
    1,
    Math.ceil(filteredApplicants.length / pageSize)
  );

  const firstItem = filteredApplicants.length === 0
    ? 0
    : start + 1;

  const lastItem = Math.min(
    start + pageSize,
    filteredApplicants.length
  );

  if (showingCount) {
    showingCount.textContent =
      `Showing ${firstItem}–${lastItem} of ${filteredApplicants.length}`;
  }

  if (pageInfo) {
    pageInfo.textContent =
      `Page ${currentPage} of ${totalPages}`;
  }

  if (prevPage) {
    prevPage.disabled = currentPage <= 1;
  }

  if (nextPage) {
    nextPage.disabled = currentPage >= totalPages;
  }

  if (emptyState) {
    emptyState.hidden = filteredApplicants.length !== 0;
  }

  const tableWrapper = tableBody.closest(".table-wrapper");

  if (tableWrapper) {
    tableWrapper.style.display =
      filteredApplicants.length === 0 ? "none" : "block";
  }
}


/* =========================================================
   7. SELECT APPLICANT
   ========================================================= */

function selectApplicant(id) {
  const applicant = applicants.find(
    item => item.id === id
  );

  if (!applicant) return;

  selectedApplicantId = id;

  if (detailAvatar) {
    detailAvatar.src = applicant.avatar;
    detailAvatar.alt = applicant.name;
  }

  if (detailName) {
    detailName.textContent = applicant.name;
  }

  if (detailEmail) {
    detailEmail.textContent = applicant.email;
  }

  if (detailUid) {
    detailUid.textContent = `User ID: ${applicant.uid}`;
  }

  if (detailRole) {
    detailRole.textContent = applicant.role;
    detailRole.className =
      `role-badge ${getRoleClass(applicant.role)}`;
  }

  renderDocuments(applicant);
  renderInformation(applicant);
  updateDetailStatus(applicant.status);
  updateReviewControls(applicant);

  renderTable();

  // Open details panel on smaller screens
  if (detailsPanel) {
    detailsPanel.classList.add("mobile-open");
  }
}


/* =========================================================
   8. DOCUMENT PREVIEW
   ========================================================= */

function renderDocuments(applicant) {
  if (!documentList) return;

  if (!applicant.documents.length) {
    documentList.innerHTML = `
      <div class="document-placeholder">
        No documents uploaded.
      </div>
    `;
    return;
  }

  documentList.innerHTML = applicant.documents.map(doc => {
    const size = doc.fileSize
      ? `${(doc.fileSize / 1024).toFixed(1)} KB`
      : "Size unavailable";

    const format = doc.format
      ? doc.format.toUpperCase()
      : "FILE";

    const documentKey = String(doc.documentKey || "");

    return `
      <div class="document-item">
        <div class="document-file-icon"
             aria-hidden="true">📄</div>

        <span>${escapeHTML(doc.name)}</span>
        <small>${escapeHTML(doc.fileName)}</small>
        <small>${escapeHTML(format)} · ${escapeHTML(size)}</small>

        <button
          type="button"
          class="document-preview-btn"
          data-document-key="${escapeHTML(documentKey)}"
          ${documentKey ? "" : "disabled"}
        >
          Preview Document
        </button>
      </div>
    `;
  }).join("");
}


/* Securely request and open an authenticated Cloudinary document. */
if (documentList && !documentList.dataset.previewHandlerAttached) {
  documentList.dataset.previewHandlerAttached = "true";

  documentList.addEventListener("click", async event => {
    const button = event.target.closest(".document-preview-btn");

    if (!button || button.disabled) return;

    const applicant = applicants.find(
      item => item.id === selectedApplicantId
    );

    if (!applicant || !applicant.uid) {
      showToast("Applicant information is unavailable.");
      return;
    }

    const documentKey = button.dataset.documentKey;

    if (!documentKey) {
      showToast("Document information is unavailable.");
      return;
    }

    // Open synchronously to avoid browser popup blocking.
    const previewWindow = window.open("about:blank", "_blank");

    if (!previewWindow) {
      showToast("Please allow pop-ups for this dashboard.");
      return;
    }

    button.disabled = true;
    button.textContent = "Opening...";

    try {
      const endpoint =
        `/api/admin/kyc/${encodeURIComponent(applicant.uid)}` +
        `/documents/${encodeURIComponent(documentKey)}/preview`;

      const response = await fetch(endpoint, {
        method: "GET",
        headers: {
          "Accept": "application/json"
        },
        credentials: "same-origin"
      });

      const data = await response.json();

      if (!response.ok || !data.success || !data.previewUrl) {
        throw new Error(
          data.message || `Preview request failed (${response.status}).`
        );
      }

      previewWindow.location.href = data.previewUrl;

    } catch (error) {
      console.error("KYC document preview failed:", error);

      previewWindow.close();

      showToast(
        error.message || "Could not securely open this document."
      );

    } finally {
      button.disabled = false;
      button.textContent = "Preview Document";
    }
  });
}

/* =========================================================
   9. APPLICANT INFORMATION
   ========================================================= */

function renderInformation(applicant) {
  if (!informationList) return;

  const fields = [
    ["Application ID", applicant.id],
    ["Full Name", applicant.name],
    ["Email", applicant.email],
    ["Phone", applicant.phone],
    ["Role", applicant.role],
    ["Address", applicant.address],
    ["Submitted", applicant.submitted],
    ["User ID", applicant.uid]
  ];

  if (applicant.rejectionReason) {
    fields.push([
      "Rejection Reason",
      applicant.rejectionReason
    ]);
  }

  informationList.innerHTML = fields.map(([label, value]) => `
    <div class="info-item">
      <span>${escapeHTML(label)}</span>
      <strong>${escapeHTML(value)}</strong>
    </div>
  `).join("");
}


/* =========================================================
   10. DETAIL STATUS DISPLAY
   ========================================================= */

function updateDetailStatus(status) {
  if (!detailStatus) return;

  detailStatus.className = "status-banner";

  if (status === "Approved") {
    detailStatus.classList.add("approved");
    detailStatus.textContent = "✓ Approved";
  } else if (status === "Rejected") {
    detailStatus.classList.add("rejected");
    detailStatus.textContent = "✕ Rejected";
  } else {
    detailStatus.classList.add("pending");
    detailStatus.textContent = "◷ Pending Review";
  }
}


/* =========================================================
   11. REVIEW CONTROL STATE
   ========================================================= */

function updateReviewControls(applicant) {
  const approveButton = getElement("btnApprove");
  const rejectButton = getElement("btnReject");

  const alreadyReviewed = applicant.status !== "Pending";
  const disabled = alreadyReviewed || reviewInProgress;

  if (approveButton) {
    approveButton.disabled = disabled;
  }

  if (rejectButton) {
    rejectButton.disabled = disabled;
  }

  document.querySelectorAll('input[name="decision"]').forEach(radio => {
    radio.disabled = disabled;
    radio.checked = radio.value === "approve";
  });

  if (rejectionField) {
    rejectionField.style.display = "none";
  }

  if (rejectReason) {
    rejectReason.value = "";
  }

  if (alreadyReviewed) {
    showReviewMessage(applicant.status);
  }
}


function showReviewMessage(status) {
  const reviewSection = document.querySelector(".review-section");

  if (!reviewSection) return;

  const existingMessage = reviewSection.querySelector(
    ".review-completed-message"
  );

  if (existingMessage) {
    existingMessage.remove();
  }

  const message = document.createElement("p");

  message.className = "review-completed-message";

  if (status === "Pending") {
    message.textContent =
      "Review actions will be enabled after secure backend integration.";
  } else {
    message.textContent = status === "Approved"
      ? "This application has already been approved."
      : "This application has already been rejected.";
  }

  message.style.cssText = `
    margin-top: 12px;
    color: #68796f;
    font-size: 11px;
  `;

  reviewSection.appendChild(message);
}


/* =========================================================
   12. SEARCH AND FILTERS
   ========================================================= */

function applyFilters() {
  const query = searchInput?.value.trim().toLowerCase() || "";

  const role = roleFilter?.value || "";

  const status = statusFilter?.value || "";

  filteredApplicants = applicants.filter(applicant => {

    const searchableValues = [
      applicant.name,
      applicant.email,
      applicant.id,
      applicant.uid,
      applicant.phone
    ];

    const matchesSearch = searchableValues.some(value =>
      String(value).toLowerCase().includes(query)
    );

    const matchesRole =
      !role || applicant.role.toLowerCase() === role.toLowerCase();

    const matchesStatus =
      !status || applicant.status.toLowerCase() === status.toLowerCase();

    return matchesSearch && matchesRole && matchesStatus;
  });

  currentPage = 1;

  // Keep the details panel synchronized with the filtered results
  const selectedStillVisible = filteredApplicants.some(
    applicant => applicant.id === selectedApplicantId
  );

  if (!selectedStillVisible) {
    if (filteredApplicants.length > 0) {
      selectedApplicantId = filteredApplicants[0].id;
      selectApplicant(selectedApplicantId);
    } else {
      selectedApplicantId = null;

      if (detailsPanel) {
        detailsPanel.classList.remove("mobile-open");
      }
    }
  } else {
    renderTable();
  }

  if (filteredApplicants.length === 0) {
    renderTable();
  }
}


/* =========================================================
   13. FILTER EVENT LISTENERS
   ========================================================= */

searchInput?.addEventListener("input", applyFilters);

roleFilter?.addEventListener("change", applyFilters);

statusFilter?.addEventListener("change", applyFilters);

getElement("searchBtn")?.addEventListener("click", applyFilters);

getElement("resetBtn")?.addEventListener("click", () => {

  if (searchInput) searchInput.value = "";

  if (roleFilter) roleFilter.value = "";

  if (statusFilter) statusFilter.value = "";

  applyFilters();
});


/* =========================================================
   14. FLASK STATUS QUERY PARAMETER
   Supports:
   /kyc?status=Pending
   /kyc?status=Approved
   /kyc?status=Rejected
   ========================================================= */

function initializeURLFilters() {
  const params = new URLSearchParams(window.location.search);

  const requestedStatus = params.get("status");

  if (!requestedStatus || !statusFilter) return;

  const matchingOption = Array.from(statusFilter.options).find(option =>
    option.value.toLowerCase() === requestedStatus.toLowerCase()
  );

  if (matchingOption) {
    statusFilter.value = matchingOption.value;
  }
}


/* =========================================================
   15. PAGINATION
   ========================================================= */

prevPage?.addEventListener("click", () => {

  if (currentPage > 1) {
    currentPage--;
    renderTable();
  }

});


nextPage?.addEventListener("click", () => {

  const totalPages = Math.max(
    1,
    Math.ceil(filteredApplicants.length / pageSize)
  );

  if (currentPage < totalPages) {
    currentPage++;
    renderTable();
  }

});


/* =========================================================
   16. DOCUMENT / INFORMATION TABS
   ========================================================= */

function activateTab(button) {
  const selectedTab = button.dataset.tab;

  document.querySelectorAll(".tab-button").forEach(tab => {
    const active = tab === button;

    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });

  const documentsTab = getElement("documentsTab");
  const informationTab = getElement("informationTab");

  if (documentsTab) {
    const active = selectedTab === "documents";

    documentsTab.hidden = !active;
    documentsTab.classList.toggle("active", active);
  }

  if (informationTab) {
    const active = selectedTab === "information";

    informationTab.hidden = !active;
    informationTab.classList.toggle("active", active);
  }
}


document.querySelectorAll(".tab-button").forEach(button => {

  button.addEventListener("click", () => {
    activateTab(button);
  });

});


/* =========================================================
   17. APPROVE / REJECT APPLICATION
   ========================================================= */

async function updateApplicationStatus(newStatus) {
  const applicant = getSelectedApplicant();

  if (!applicant) {
    showToast("Please select an application first.");
    return;
  }

  if (applicant.status !== "Pending") {
    showToast("This application has already been reviewed.");
    return;
  }

  if (reviewInProgress) {
    return;
  }

  const decision = newStatus.toLowerCase();
  const reason = rejectReason?.value.trim() || "";

  if (decision === "rejected" && !reason) {
    if (rejectionField) {
      rejectionField.style.display = "block";
    }

    document.querySelectorAll('input[name="decision"]').forEach(radio => {
      radio.checked = radio.value === "reject";
    });

    rejectReason?.focus();
    showToast("Please enter a rejection reason.");
    return;
  }

  const confirmation = confirm(
    `Are you sure you want to ${decision} this application?`
  );

  if (!confirmation) return;

  reviewInProgress = true;
  updateReviewControls(applicant);

  try {
    const response = await fetch(
      `/api/admin/kyc/${encodeURIComponent(applicant.uid)}/review`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        credentials: "same-origin",
        body: JSON.stringify({
          status: decision,
          rejectionReason: decision === "rejected" ? reason : ""
        })
      }
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || `Review request failed (${response.status}).`
      );
    }

    showToast(data.message || `Application ${decision} successfully.`);

    // Reload the authoritative status from Flask and Firestore.
    await loadKYCApplications();

    updateCounters();

    // Re-evaluate filters and select a current application.
    selectedApplicantId = null;
    applyFilters();

  } catch (error) {
    console.error("KYC review failed:", error);

    showToast(
      error.message || "Could not save the review decision."
    );

    // Restore controls using the current application state.
    const currentApplicant = getSelectedApplicant();

    if (currentApplicant) {
      updateReviewControls(currentApplicant);
    }

  } finally {
    reviewInProgress = false;

    const currentApplicant = getSelectedApplicant();

    if (currentApplicant) {
      updateReviewControls(currentApplicant);
    }
  }
}


/* =========================================================
   18. APPROVE BUTTON
   ========================================================= */

getElement("btnApprove")?.addEventListener("click", () => {
  updateApplicationStatus("Approved");
});


/* =========================================================
   19. REJECT BUTTON
   ========================================================= */

getElement("btnReject")?.addEventListener("click", () => {
  if (rejectReason && !rejectReason.value.trim()) {
    if (rejectionField) {
      rejectionField.style.display = "block";
    }

    document.querySelectorAll('input[name="decision"]').forEach(radio => {
      radio.checked = radio.value === "reject";
    });

    rejectReason.focus();
    showToast("Enter the rejection reason, then click Reject again.");
    return;
  }

  updateApplicationStatus("Rejected");
});


/* =========================================================
   20. REJECTION REASON VISIBILITY
   ========================================================= */

document.querySelectorAll('input[name="decision"]').forEach(radio => {

  radio.addEventListener("change", () => {

    if (!rejectionField) return;

    const showReason =
      radio.value === "reject" && radio.checked;

    rejectionField.style.display =
      showReason ? "block" : "none";

  });

});


/* =========================================================
   21. CLOSE DETAILS PANEL
   ========================================================= */

getElement("closeDetails")?.addEventListener("click", () => {

  detailsPanel?.classList.remove("mobile-open");

});


/* =========================================================
   22. SHARED SIDEBAR MOBILE TOGGLE
   ========================================================= */

function initializeSidebar() {
  const menuButton =
    getElement("menuToggle") || getElement("menuButton");

  const sidebar = document.querySelector(".sidebar");

  if (!menuButton || !sidebar) return;

  menuButton.addEventListener("click", () => {

    const isOpen = sidebar.classList.toggle("open");

    menuButton.setAttribute(
      "aria-expanded",
      String(isOpen)
    );

  });

  // Close sidebar after selecting a navigation link
  sidebar.querySelectorAll(".nav-link").forEach(link => {

    link.addEventListener("click", () => {
      sidebar.classList.remove("open");

      menuButton.setAttribute("aria-expanded", "false");
    });

  });

  // Close sidebar when clicking outside it on mobile
  document.addEventListener("click", event => {

    if (
      window.innerWidth <= 800 &&
      sidebar.classList.contains("open") &&
      !sidebar.contains(event.target) &&
      !menuButton.contains(event.target)
    ) {
      sidebar.classList.remove("open");

      menuButton.setAttribute("aria-expanded", "false");
    }

  });
}


/* =========================================================
   23. INITIALIZE PAGE
   ========================================================= */

function initializeKYCPage() {

  // Apply Flask query-string filter before rendering
  initializeURLFilters();

  // Calculate statistics
  updateCounters();

  // Initialize shared navigation
  initializeSidebar();

  // Apply initial filters
  applyFilters();

  // Select first matching applicant if available
  if (filteredApplicants.length > 0) {

    const selected = filteredApplicants.find(
      applicant => applicant.id === selectedApplicantId
    );

    selectApplicant(
      selected ? selected.id : filteredApplicants[0].id
    );

  } else {
    renderTable();
  }

  // Set initial active tab
  const initialTab = document.querySelector(
    '.tab-button[data-tab="documents"]'
  );

  if (initialTab) {
    activateTab(initialTab);
  }
}


async function startKYCPage() {
  await loadKYCApplications();
  initializeKYCPage();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startKYCPage);
} else {
  startKYCPage();
}
