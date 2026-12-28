
/* ======================================
   KISAN ADMIN DASHBOARD
   Frontend demonstration using sample data
   Firebase integration will come later.
====================================== */

// ======================================
// SAMPLE KYC APPLICATIONS
// Demo data only. Replace with Firebase data later.
// ======================================

const applications = [
    {
        id: "KISAN001",
        name: "Ram Bahadur Saud",
        email: "ram@example.com",
        role: "Farmer",
        date: "2026-12-24",
        documents: ["Citizenship Document"],
        status: "pending",
        reason: ""
    },
    {
        id: "KISAN002",
        name: "Sita Sharma",
        email: "sita@example.com",
        role: "Buyer",
        date: "2026-12-23",
        documents: ["Identity Document"],
        status: "approved",
        reason: ""
    },
    {
        id: "KISAN003",
        name: "Hari Thapa",
        email: "hari@example.com",
        role: "Logistics",
        date: "2026-12-23",
        documents: ["Identity Document", "Driving Licence"],
        status: "pending",
        reason: ""
    },
    {
        id: "KISAN004",
        name: "Mina Gurung",
        email: "mina@example.com",
        role: "Vet / Expert",
        date: "2026-12-22",
        documents: ["Qualification Certificate", "Identity Document"],
        status: "pending",
        reason: ""
    },
    {
        id: "KISAN005",
        name: "Krishna Karki",
        email: "krishna@example.com",
        role: "Wholesaler",
        date: "2026-12-21",
        documents: ["Business Registration", "Identity Document"],
        status: "rejected",
        reason: "Document image was unclear."
    },
    {
        id: "KISAN006",
        name: "Gita Adhikari",
        email: "gita@example.com",
        role: "Farmer",
        date: "2026-12-20",
        documents: ["Citizenship Document"],
        status: "approved",
        reason: ""
    }
];


// ======================================
// HELPER FUNCTIONS
// ======================================

function getElement(id) {
    return document.getElementById(id);
}

function setText(id, value) {
    const element = getElement(id);

    if (element) {
        element.textContent = value;
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

function getStatusBadge(status) {
    const safeStatus = escapeHTML(status);

    return `
        <span class="status-badge status-${safeStatus}">
            ${safeStatus}
        </span>
    `;
}

function formatDate(date) {
    if (!date) return "N/A";

    const parsedDate = new Date(date + "T00:00:00");

    if (Number.isNaN(parsedDate.getTime())) {
        return "N/A";
    }

    return parsedDate.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}


// ======================================
// DASHBOARD STATISTICS
// ======================================

function updateStatistics() {
    const total = applications.length;

    const pending = applications.filter(
        item => item.status === "pending"
    ).length;

    const approved = applications.filter(
        item => item.status === "approved"
    ).length;

    const rejected = applications.filter(
        item => item.status === "rejected"
    ).length;

    setText("totalCount", total);
    setText("pendingCount", pending);
    setText("approvedCount", approved);
    setText("rejectedCount", rejected);

    setText("summaryPending", pending);
    setText("summaryApproved", approved);
    setText("summaryRejected", rejected);

    setText("pendingNavCount", pending);

    updateRoleAnalytics();
}


// ======================================
// ROLE ANALYTICS
// ======================================

function updateRoleAnalytics() {
    const roles = [
        "Farmer",
        "Buyer",
        "Wholesaler",
        "Vet / Expert",
        "Logistics"
    ];

    const container = getElement("roleAnalytics");

    if (!container) return;

    container.innerHTML = "";

    const total = applications.length || 1;

    roles.forEach(role => {
        const count = applications.filter(
            item => item.role === role
        ).length;

        const percentage = (count / total) * 100;

        container.innerHTML += `
            <div class="role-row">
                <span>${escapeHTML(role)}</span>

                <div class="role-bar">
                    <div
                        class="role-bar-fill"
                        style="width: ${percentage}%">
                    </div>
                </div>

                <span class="role-value">${count}</span>
            </div>
        `;
    });
}


// ======================================
// RECENT APPLICATIONS
// ======================================

function renderRecentApplications() {
    const container = getElement("recentTableBody");

    if (!container) return;

    const recent = [...applications]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5);

    if (recent.length === 0) {
        container.innerHTML = `
            <tr>
                <td colspan="5" class="empty-row">
                    No applications found.
                </td>
            </tr>
        `;

        return;
    }

    container.innerHTML = recent.map(item => {
        const initials = item.name
            .split(" ")
            .map(word => word[0])
            .slice(0, 2)
            .join("")
            .toUpperCase();

        return `
            <tr>
                <td>
                    <div class="applicant-cell">
                        <div class="applicant-avatar">
                            ${escapeHTML(initials)}
                        </div>

                        <div>
                            <div class="applicant-name">
                                ${escapeHTML(item.name)}
                            </div>

                            <div class="applicant-email">
                                ${escapeHTML(item.email)}
                            </div>
                        </div>
                    </div>
                </td>

                <td>${escapeHTML(item.role)}</td>

                <td>${formatDate(item.date)}</td>

                <td>${getStatusBadge(item.status)}</td>

                <td>
                    <button
                        class="view-button"
                        type="button"
                        onclick="openKYCPage()">
                        View
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}


// ======================================
// FLASK ROUTE NAVIGATION
// ======================================

// Find a sidebar link using its visible label.
// Flask handles the actual page navigation.

function findNavigationLink(label) {
    const links = document.querySelectorAll(".sidebar .nav-link");

    return [...links].find(link =>
        link.textContent.trim().toLowerCase().includes(
            label.toLowerCase()
        )
    );
}

function navigateToKYC(label) {
    const link = findNavigationLink(label);

    if (link && link.getAttribute("href")) {
        window.location.href = link.href;
    } else {
        console.error(
            `Could not find the sidebar link: ${label}`
        );
    }
}

function openKYCPage() {
    navigateToKYC("KYC Applications");
}

function openPendingKYC() {
    navigateToKYC("Pending Verification");
}


// ======================================
// DASHBOARD BUTTONS
// ======================================

function initializeDashboardButtons() {
    const reviewPendingBtn = getElement("reviewPendingBtn");

    if (reviewPendingBtn) {
        reviewPendingBtn.addEventListener("click", openPendingKYC);
    }

    const viewAllBtn = getElement("viewAllBtn");

    if (viewAllBtn) {
        viewAllBtn.addEventListener("click", openKYCPage);
    }
}


// ======================================
// MOBILE SIDEBAR
// ======================================

function initializeSidebar() {
    const sidebar = getElement("sidebar");

    // Support both IDs while the shared topbar is being finalized.
    const menuButton =
        getElement("menuButton") ||
        getElement("menuToggle");

    if (!sidebar || !menuButton) return;

    menuButton.addEventListener("click", function () {
        const isOpen = sidebar.classList.toggle("open");

        menuButton.setAttribute(
            "aria-expanded",
            String(isOpen)
        );
    });

    // Close the mobile sidebar after selecting a page.
    document.querySelectorAll(".sidebar .nav-link").forEach(link => {
        link.addEventListener("click", function () {
            sidebar.classList.remove("open");
            menuButton.setAttribute("aria-expanded", "false");
        });
    });
}


// ======================================
// INITIALIZE DASHBOARD
// ======================================

function refreshDashboard() {
    updateStatistics();
    renderRecentApplications();
}

document.addEventListener("DOMContentLoaded", function () {
    refreshDashboard();
    initializeDashboardButtons();
    initializeSidebar();
});
