
"use strict";

// ========================================
// KISAN ADMIN - USERS PAGE
// Firebase-connected, read-only user directory
// ========================================


// ========================================
// FIRESTORE DATA PROVIDED BY FLASK
// ========================================

const rawUsers = Array.isArray(window.KISAN_USERS)
    ? window.KISAN_USERS
    : [];

const usersError = window.KISAN_USERS_ERROR || null;


// ========================================
// MAP FIRESTORE USER DATA
// ========================================

function mapFirestoreUser(user) {

    const locationParts = [
        user.address,
        user.district,
        user.province
    ].filter(Boolean);

    return {
        name: user.fullName || "Unknown User",
        email: user.email || "Not available",
        phone: user.phoneNumber || "Not provided",
        reg: user.createdAt || "Not available",
        location: locationParts.length
            ? locationParts.join(", ")
            : "Not provided",
        uid: user.uid || "",
        role: user.role || "Unknown",
        accountStatus: user.accountStatus || "Unknown",
        kycStatus: user.kycStatus || "Not submitted",
        emailVerified: Boolean(user.emailVerified),
        isProfileComplete: Boolean(user.isProfileComplete),
        authProvider: user.authProvider || "Unknown",
        profileImage: user.profileImage || null
    };
}

const users = rawUsers.map(mapFirestoreUser);


// ========================================
// DOM ELEMENTS
// ========================================

const getElement = (id) => document.getElementById(id);

const tableBody = getElement("usersTableBody");

const searchInput = getElement("userSearch");
const roleFilter = getElement("roleFilter");
const statusFilter = getElement("statusFilter");

const resetButton = getElement("resetUserFilters");

const totalUsersElement = getElement("totalUsers");
const resultCountElement = getElement("usersResultCount");
const showingTextElement = getElement("usersShowingText");

const emptyDetails = getElement("userDetailsEmpty");
const selectedDetails = getElement("selectedUserDetails");


// ========================================
// STATE
// ========================================

let selectedUserId = null;


// ========================================
// HELPER FUNCTIONS
// ========================================

function normalize(value) {
    return String(value ?? "").toLowerCase().trim();
}


// Normalize different Firebase role values
// into the role names used by the dropdown.

function normalizeRole(role) {

    const value = normalize(role)
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ");

    const vetRoles = [
        "vet",
        "expert",
        "vet expert",
        "vet / expert",
        "agriculture expert"
    ];

    const logisticsRoles = [
        "logisticprovider",
        "logistic provider",
        "logistics provider",
        "logistics",
        "logistic",
        "logistics partner",
        "logistic partner"
    ];

    if (vetRoles.includes(value)) {
        return "vet / expert";
    }

    if (logisticsRoles.includes(value)) {
        return "logistics";
    }

    return value;
}


function setText(id, value) {

    const element = getElement(id);

    if (element) {
        element.textContent =
            value !== undefined && value !== null && value !== ""
                ? value
                : "Not provided";
    }
}


function getInitials(name) {

    return String(name || "User")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part.charAt(0))
        .join("")
        .toUpperCase();
}


// ========================================
// ROLE BADGE COLORS
// ========================================

function getRoleClass(role) {

    const normalizedRole = normalizeRole(role);

    if (normalizedRole === "farmer") return "role-farmer";
    if (normalizedRole === "buyer") return "role-buyer";
    if (normalizedRole === "wholesaler") return "role-wholesaler";

    if (normalizedRole === "vet / expert") {
        return "role-vet";
    }

    if (normalizedRole === "logistics") {
        return "role-logistics";
    }

    return "role-default";
}


// ========================================
// KYC STATUS COLORS
// ========================================

function getStatusClass(status) {

    const normalizedStatus = normalize(status);

    if (normalizedStatus === "pending") return "pending";
    if (normalizedStatus === "approved") return "approved";
    if (normalizedStatus === "rejected") return "rejected";

    return "unknown";
}


// ========================================
// CREATE HTML ELEMENTS SAFELY
// ========================================

function createElement(tag, className, text) {

    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}


// ========================================
// TOTAL USERS
// ========================================

function updateTotalUsers() {

    if (totalUsersElement) {
        totalUsersElement.textContent = users.length;
    }
}


// ========================================
// RENDER USER TABLE
// ========================================

function renderUsersTable(filteredUsers) {

    if (!tableBody) return;

    tableBody.replaceChildren();

    if (filteredUsers.length === 0) {

        const row = document.createElement("tr");

        const message = usersError
            ? usersError
            : users.length === 0
                ? "No registered users found."
                : "No users found matching your search.";

        const cell = createElement("td", "users-loading", message);

        cell.colSpan = 6;

        row.appendChild(cell);
        tableBody.appendChild(row);

        updateShowingCount(0);

        return;
    }

    filteredUsers.forEach(user => {

        const row = document.createElement("tr");

        row.dataset.uid = user.uid;
        row.tabIndex = 0;
        row.setAttribute("aria-label", `View ${user.name}`);

        if (user.uid === selectedUserId) {
            row.classList.add("selected");
            row.setAttribute("aria-selected", "true");
        }

        // USER NAME AND EMAIL

        const userCell = document.createElement("td");

        const userWrapper = createElement("div", "applicant-cell");

        const avatar = createElement(
            "div",
            "user-profile-avatar users-table-avatar",
            getInitials(user.name)
        );

        const userInfo = document.createElement("div");

        const name = createElement(
            "strong",
            "applicant-name",
            user.name
        );

        const email = createElement(
            "span",
            "applicant-email",
            user.email
        );

        userInfo.append(name, email);
        userWrapper.append(avatar, userInfo);
        userCell.appendChild(userWrapper);


        // ROLE

        const roleCell = document.createElement("td");

        const roleBadge = createElement(
            "span",
            `role-pill ${getRoleClass(user.role)}`,
            user.role
        );

        roleCell.appendChild(roleBadge);


        // PHONE

        const phoneCell = createElement(
            "td",
            "",
            user.phone
        );


        // REGISTRATION DATE

        const dateCell = createElement(
            "td",
            "",
            user.reg
        );


        // KYC STATUS

        const statusCell = document.createElement("td");

        const statusBadge = createElement(
            "span",
            `user-kyc-badge ${getStatusClass(user.kycStatus)}`,
            user.kycStatus
        );

        statusCell.appendChild(statusBadge);


        // VIEW BUTTON

        const actionCell = document.createElement("td");

        const viewButton = createElement(
            "button",
            "users-view-btn",
            "View"
        );

        viewButton.type = "button";

        viewButton.setAttribute(
            "aria-label",
            `View details of ${user.name}`
        );

        viewButton.addEventListener("click", event => {
            event.stopPropagation();
            selectUser(user);
        });

        actionCell.appendChild(viewButton);


        row.append(
            userCell,
            roleCell,
            phoneCell,
            dateCell,
            statusCell,
            actionCell
        );

        row.addEventListener("click", () => {
            selectUser(user);
        });

        row.addEventListener("keydown", event => {

            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                selectUser(user);
            }

        });

        tableBody.appendChild(row);
    });

    updateShowingCount(filteredUsers.length);
}


// ========================================
// UPDATE RESULT COUNTS
// ========================================

function updateShowingCount(count) {

    const label = `Showing ${count} of ${users.length} users`;

    if (resultCountElement) {
        resultCountElement.textContent = label;
    }

    if (showingTextElement) {
        showingTextElement.textContent = label;
    }
}


// ========================================
// SELECT USER
// ========================================

function selectUser(user) {

    if (!user) return;

    selectedUserId = user.uid;

    if (tableBody) {

        tableBody.querySelectorAll("tr").forEach(row => {

            const isSelected = row.dataset.uid === user.uid;

            row.classList.toggle("selected", isSelected);

            row.setAttribute(
                "aria-selected",
                String(isSelected)
            );

        });
    }


    // PROFILE AVATAR

    const avatar = getElement("detailAvatar");

    if (avatar) {
        avatar.textContent = getInitials(user.name);
        avatar.removeAttribute("src");
        avatar.setAttribute("aria-label", `${user.name} avatar`);
    }


    // PERSONAL INFORMATION

    setText("detailName", user.name);
    setText("detailEmail", user.email);
    setText("detailPhone", user.phone);
    setText("detailLocation", user.location);
    setText("detailRegDate", user.reg);
    setText("detailUid", user.uid);
    setText("detailRole", user.role);


    // KYC STATUS

    const kycStatus = getElement("detailKycStatus");

    if (kycStatus) {

        kycStatus.className =
            `user-kyc-badge ${getStatusClass(user.kycStatus)}`;

        kycStatus.textContent = `KYC ${user.kycStatus}`;
    }


    // ACCOUNT STATUS

    setText("detailAccountStatus", user.accountStatus);
    setText("detailVerification", user.kycStatus);


    // SHOW SELECTED USER

    if (emptyDetails) {
        emptyDetails.hidden = true;
    }

    if (selectedDetails) {
        selectedDetails.hidden = false;
    }
}


// ========================================
// CLEAR USER DETAILS
// ========================================

function clearUserDetails() {

    selectedUserId = null;

    if (emptyDetails) {
        emptyDetails.hidden = false;
    }

    if (selectedDetails) {
        selectedDetails.hidden = true;
    }

    if (tableBody) {

        tableBody.querySelectorAll("tr").forEach(row => {

            row.classList.remove("selected");
            row.setAttribute("aria-selected", "false");

        });
    }
}


// ========================================
// SEARCH AND FILTER
// ========================================

function applyFilters() {

    const query = normalize(searchInput?.value);

    const selectedRole = normalizeRole(roleFilter?.value);

    const selectedStatus = normalize(statusFilter?.value);

    const filteredUsers = users.filter(user => {

        const searchableText = normalize([
            user.name,
            user.email,
            user.phone,
            user.uid,
            user.location,
            user.role
        ].join(" "));

        const matchesSearch =
            !query || searchableText.includes(query);

        const matchesRole =
            !selectedRole ||
            normalizeRole(user.role) === selectedRole;

        const matchesStatus =
            !selectedStatus ||
            normalize(user.kycStatus) === selectedStatus;

        return matchesSearch && matchesRole && matchesStatus;

    });

    renderUsersTable(filteredUsers);

    if (
        selectedUserId &&
        !filteredUsers.some(user => user.uid === selectedUserId)
    ) {
        clearUserDetails();
    }
}


// ========================================
// RESET FILTERS
// ========================================

function resetFilters() {

    if (searchInput) searchInput.value = "";
    if (roleFilter) roleFilter.value = "";
    if (statusFilter) statusFilter.value = "";

    clearUserDetails();
    applyFilters();
}


// ========================================
// EVENT LISTENERS
// ========================================

if (searchInput) {
    searchInput.addEventListener("input", applyFilters);
}

if (roleFilter) {
    roleFilter.addEventListener("change", applyFilters);
}

if (statusFilter) {
    statusFilter.addEventListener("change", applyFilters);
}

if (resetButton) {
    resetButton.addEventListener("click", resetFilters);
}


// ========================================
// INITIALIZE USERS PAGE
// ========================================

document.addEventListener("DOMContentLoaded", () => {

    if (!tableBody) {
        console.error("KISAN Users: usersTableBody was not found.");
        return;
    }

    updateTotalUsers();

    clearUserDetails();

    applyFilters();

});
