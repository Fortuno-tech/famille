// --- CONFIGURATION ---
const PIN_SECRET = "123456";
const SARANY_ISAM_BOLANA = 2000;
let myChart = null; // Hitahirizana ny graphe.fil
let members = []; // Hozakain'ny Firebase ny fenoina eto
//grrr
let announcements = [];
let isAdmin = false;
let meetings = [];
let previousAnnouncementId = null;
let previousMeetingId = null;
let toastTimeout = null;

const ANNOUNCEMENT_KEY = "lastAnnouncementRead";
const MEETING_KEY = "lastMeetingRead";
// 1. MIANDRY NY FIREBASE HO VONONA
// Satria "type=module" ny any amin'ny HTML, miandry kely isika vao manomboka
const checkFirebase = setInterval(() => {
  if (window.db && window.fs) {
    clearInterval(checkFirebase);
    initFirebaseSync(); // Rehefa vonona ny Firebase vao manomboka ny sync
  }
}, 500);

// 2. SYNCHRONISATION EN TEMPS RÉEL (FIANDRIANA NY DATA)
function initFirebaseSync() {
  const { collection, onSnapshot, query, orderBy } = window.fs;

  // Alaina ny data rehetra ao amin'ny collection "members" ary alahatra araka ny anarana
  const q = query(collection(window.db, "members"), orderBy("name", "asc"));

  onSnapshot(
    q,
    (snapshot) => {
      members = [];
      snapshot.forEach((doc) => {
        members.push({ id: doc.id, ...doc.data() });
      });
      renderData(); // Havaozina ny dashboard isaky ny misy fiovana
    },
    (error) => {
      console.error("Fahadisoana tamin'ny Firestore:", error);
    },
  );

  const announcementsQuery = window.fs.collection(window.db, "announcements");

  window.fs.onSnapshot(announcementsQuery, (snapshot) => {
    announcements = [];

    snapshot.forEach((doc) => {
      announcements.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    announcements.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    renderAnnouncements();
  });

  const meetingsRef = window.fs.collection(window.db, "meetings");

  window.fs.onSnapshot(meetingsRef, (snapshot) => {
    meetings = [];

    snapshot.forEach((doc) => {
      meetings.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    meetings.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    renderMeetings();
  });
}

// 3. Fampisehoana ny data (Dashboard + Admin)
function renderData() {
  const publicTable = document.getElementById("publicTableBody");
  const adminTable = document.getElementById("adminTableBody");
  if (!publicTable || !adminTable) return;

  publicTable.innerHTML = "";
  adminTable.innerHTML = "";

  let totalCollected = 0;
  let fullPaidCount = 0;
  let monthlyTotals = new Array(12).fill(0);
  const searchPublic =
    document.getElementById("searchMember")?.value.toLowerCase() || "";

  const searchAdmin =
    document.getElementById("searchAdmin")?.value.toLowerCase() || "";

  members
    .filter((m) => {
      const matchPublic = m.name.toLowerCase().includes(searchPublic);
      const matchAdmin = m.name.toLowerCase().includes(searchAdmin);
      return matchPublic && matchAdmin;
    })
    .forEach((m) => {
      const val = m.totalPaid || 0;
      totalCollected += val;
      if (val >= 24000) fullPaidCount++;

      const monthsPaidCount = Math.min(
        12,
        Math.floor(val / SARANY_ISAM_BOLANA),
      );
      for (let i = 0; i < monthsPaidCount; i++)
        monthlyTotals[i] += SARANY_ISAM_BOLANA;

      // --- Render Tabilao Public ---
      let monthCells = "";
      for (let i = 1; i <= 12; i++) {
        monthCells += `<td class="p-2 text-center border-b border-slate-50">
                <span class="inline-block w-2.5 h-2.5 rounded-full ${i <= monthsPaidCount ? "bg-emerald-500 shadow-sm" : "bg-slate-200"}"></span>
            </td>`;
      }

      publicTable.innerHTML += `
            <tr class="hover:bg-slate-50 transition">
                <td class="p-4 font-bold text-slate-700 border-b border-slate-50">${m.name}</td>
                ${monthCells}
                <td class="p-4 text-right font-black text-indigo-600 border-b border-slate-50">${val.toLocaleString()} Ar</td>
            </tr>`;

      // --- Render Tabilao Admin ---
      adminTable.innerHTML += `
            <tr class="hover:bg-indigo-50/30 transition">
                <td class="p-4 font-bold text-slate-800 border-b border-slate-100">${m.name}</td>
                <td class="p-4 font-mono font-bold text-emerald-600 border-b border-slate-100">${val.toLocaleString()} Ar</td>
                <td class="p-4 border-b border-slate-100">

<div
class="
flex
flex-col
sm:flex-row
items-end
gap-2
">

    <button onclick="openEditModal('${m.id}')" 
        class="p-3 min-w-[44px] bg-blue-500 text-white rounded-lg shadow-sm hover:scale-110 transition">
        <i data-lucide="pencil" class="w-4"></i>
    </button>

    <button onclick="updatePayment('${m.id}', ${SARANY_ISAM_BOLANA})" 
        class="p-3 min-w-[44px] bg-emerald-500 text-white rounded-lg shadow-sm hover:scale-110 transition">
        <i data-lucide="plus-circle" class="w-4"></i>
    </button>

    <button onclick="updatePayment('${m.id}', -${SARANY_ISAM_BOLANA})" 
        class="p-3 min-w-[44px] bg-amber-500 text-white rounded-lg shadow-sm hover:scale-110 transition">
        <i data-lucide="minus-circle" class="w-4"></i>
    </button>

    <button onclick="openDeleteModal('${m.id}')"
    class="p-3 min-w-[44px] bg-rose-100 text-rose-600 rounded-lg hover:bg-rose-600 hover:text-white transition">
    <i data-lucide="trash-2" class="w-4"></i>
    </button>
</div>
</td>
            </tr>`;
    });

  // Update Stats & Graphe
  updateDashboardStats(totalCollected, fullPaidCount);
  updateChart(monthlyTotals);

  if (typeof lucide !== "undefined") lucide.createIcons();
}

// 4. ASA FIREBASE (CRUD)
async function saveMember() {
  const input = document.getElementById("adminName");
  const name = input.value.trim();
  if (!name) return;

  try {
    await window.fs.addDoc(window.fs.collection(window.db, "members"), {
      name: name,
      totalPaid: 0,
      createdAt: new Date(),
    });
    input.value = "";
  } catch (e) {
    alert("Error: " + e);
  }
}

async function updatePayment(id, amt) {
  const member = members.find((m) => m.id === id);
  const newVal = Math.max(0, (member.totalPaid || 0) + amt);

  try {
    const docRef = window.fs.doc(window.db, "members", id);
    await window.fs.updateDoc(docRef, { totalPaid: newVal });
  } catch (e) {
    console.error(e);
  }
}

//mamafa
function openDeleteModal(id) {
  document.getElementById("deleteMemberId").value = id;

  const modal = document.getElementById("deleteModal");

  modal.classList.remove("hidden");
  modal.classList.add("flex");

  if (typeof lucide !== "undefined") {
    lucide.createIcons();
  }
}

function closeDeleteModal() {
  const modal = document.getElementById("deleteModal");

  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

async function confirmDeleteMember() {
  const id = document.getElementById("deleteMemberId").value;

  try {
    await window.fs.deleteDoc(window.fs.doc(window.db, "members", id));

    closeDeleteModal();
  } catch (e) {
    console.error(e);

    alert("Erreur lors de la suppression.");
  }
}

/*async function deleteMember(id) {
  if (confirm("Hafafa tokoa ve ity mpikambana ity?")) {
    try {
      await window.fs.deleteDoc(window.fs.doc(window.db, "members", id));
    } catch (e) {
      console.error(e);
    }
  }
}*/

//modale de modification
function openEditModal(id) {
  const member = members.find((m) => m.id === id);

  if (!member) return;

  document.getElementById("editId").value = member.id;
  document.getElementById("editName").value = member.name;
  document.getElementById("editTotalPaid").value = member.totalPaid || 0;

  document.getElementById("editModal").classList.remove("hidden");

  document.getElementById("editModal").classList.add("flex");
}

function closeEditModal() {
  document.getElementById("editModal").classList.add("hidden");

  document.getElementById("editModal").classList.remove("flex");
}

async function saveEditMember() {
  const id = document.getElementById("editId").value;

  const name = document.getElementById("editName").value.trim();

  const totalPaid = Number(document.getElementById("editTotalPaid").value);

  try {
    const docRef = window.fs.doc(window.db, "members", id);

    await window.fs.updateDoc(docRef, {
      name,
      totalPaid,
    });

    closeEditModal();
  } catch (e) {
    console.error(e);
    alert("Erreur lors de la modification");
  }
}

// 5. TOOLS (Charts, Stats, Tabs)
function updateDashboardStats(total, fullCount) {
  const totalExpected = members.length * 24000;
  const percent =
    totalExpected > 0 ? Math.round((total / totalExpected) * 100) : 0;

  document.getElementById("totalCollected").innerText =
    total.toLocaleString() + " Ar";
  document.getElementById("remainingAmount").innerText =
    (totalExpected - total).toLocaleString() + " Ar";
  document.getElementById("participationRate").innerText = percent + "%";

  document.getElementById("avgPayment").innerText =
    members.length > 0
      ? Math.round(total / members.length).toLocaleString() + " Ar"
      : "0 Ar";
  document.getElementById("fullPaidCount").innerText =
    fullCount + " / " + members.length;
  document.getElementById("progressBar").style.width = percent + "%";
}

function updateChart(dataValues) {
  const canvas = document.getElementById("paymentChart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  if (myChart) myChart.destroy();
  myChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ],
      datasets: [
        {
          label: "Vola miditra",
          data: dataValues,
          borderColor: "#4f46e5",
          backgroundColor: "rgba(79, 70, 229, 0.1)",
          fill: true,
          tension: 0.4,
        },
      ],
    },
    options: { responsive: true, plugins: { legend: { display: false } } },
  });
}

window.switchTab = (id) => {
  document
    .querySelectorAll(".tab-content")
    .forEach((t) => t.classList.remove("active"));

  document.getElementById(id).classList.add("active");

  // ====== L'utilisateur lit les annonces ======
  if (id === "announcements" && announcements.length) {
    localStorage.setItem(ANNOUNCEMENT_KEY, announcements[0].id);

    updateAnnouncementBadge();
  }

  // ====== L'utilisateur lit les réunions ======
  if (id === "meetings" && meetings.length) {
    localStorage.setItem(MEETING_KEY, meetings[0].id);

    updateMeetingBadge();
  }
};

window.checkAdminAccess = () => {
  document.getElementById("adminModal").classList.remove("hidden");

  document.getElementById("adminModal").classList.add("flex");

  document.getElementById("adminPin").value = "";

  document.getElementById("adminError").classList.add("hidden");

  setTimeout(() => {
    document.getElementById("adminPin").focus();
  }, 100);

  lucide.createIcons();
};
function toggleTheme() {
  const body = document.documentElement;
  const icon = document.getElementById("themeIcon");

  if (body.getAttribute("data-theme") === "dark") {
    body.removeAttribute("data-theme");
    icon.setAttribute("data-lucide", "sun");
  } else {
    body.setAttribute("data-theme", "dark");
    icon.setAttribute("data-lucide", "moon");
  }
  lucide.createIcons(); // Pour rafraîchir l'icône soleil/lune
}

async function saveAnnouncement() {
  const message = document.getElementById("announcementInput").value.trim();

  if (!message) return;

  try {
    await window.fs.addDoc(window.fs.collection(window.db, "announcements"), {
      message,
      createdAt: new Date().toISOString(),
    });

    document.getElementById("announcementInput").value = "";

    alert("Annonce publiée !");
  } catch (e) {
    console.error(e);
  }
}

//
function renderAnnouncements() {
  const list = document.getElementById("announcementPageList");
  const badge = document.getElementById("announcementBadge");

  //
  if (
    announcements.length &&
    previousAnnouncementId &&
    announcements[0].id !== previousAnnouncementId
  ) {
    showToast("announcement", "Nouvelle annonce", announcements[0].message);
  }

  if (announcements.length) {
    previousAnnouncementId = announcements[0].id;
  }
  if (!badge) return;

  updateAnnouncementBadge();

  if (!list) return;

  list.innerHTML = "";

  announcements.forEach((a) => {
    list.innerHTML += `
<div class="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">

  <div class="flex justify-between items-start gap-4">

    <div class="flex gap-3 flex-1">

      <div class="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
        <i data-lucide="bell-ring" class="w-6 h-6 text-amber-600"></i>
      </div>

      <div>
        <h4 class="font-bold text-slate-800 mb-1">
          Fanambarana  ofisialy
        </h4>

        <p class="text-slate-700 leading-relaxed">
          ${a.message}
        </p>

        <p class="text-xs text-slate-500 mt-3">
          ${new Date(a.createdAt).toLocaleString()}
        </p>
      </div>

    </div>

    ${
      isAdmin
        ? `
      <button
        onclick="deleteAnnouncement('${a.id}')"
        class="p-2 bg-rose-100 text-rose-600 rounded-lg hover:bg-rose-600 hover:text-white transition"
      >
        <i data-lucide="trash-2" class="w-4 h-4"></i>
      </button>
    `
        : ""
    }

  </div>

</div>
`;
  });
  if (typeof lucide !== "undefined") {
    lucide.createIcons();
  }
}
//
async function deleteAnnouncement(id) {
  if (!confirm("Supprimer cette annonce ?")) return;

  try {
    await window.fs.deleteDoc(window.fs.doc(window.db, "announcements", id));
  } catch (e) {
    console.error(e);
  }
}

//
async function saveMeeting() {
  const date = document.getElementById("meetingDate").value;

  const time = document.getElementById("meetingTime").value;

  const location = document.getElementById("meetingLocation").value.trim();

  const message = document.getElementById("meetingMessage").value.trim();

  if (!date || !time || !location || !message) {
    alert("Veuillez compléter tous les champs");
    return;
  }

  try {
    await window.fs.addDoc(window.fs.collection(window.db, "meetings"), {
      date,
      time,
      location,
      message,
      createdAt: new Date().toISOString(),
    });

    document.getElementById("meetingDate").value = "";
    document.getElementById("meetingTime").value = "";
    document.getElementById("meetingLocation").value = "";
    document.getElementById("meetingMessage").value = "";

    alert("Réunion publiée avec succès");
  } catch (e) {
    console.error(e);
  }
}
//
function renderMeetings() {
  const list = document.getElementById("meetingPageList");

  const badge = document.getElementById("meetingBadge");
  //
  if (
    meetings.length &&
    previousMeetingId &&
    meetings[0].id !== previousMeetingId
  ) {
    showToast("meeting", "Nouvelle réunion", meetings[0].message);
  }

  if (meetings.length) {
    previousMeetingId = meetings[0].id;
  }
  if (!list || !badge) return;
  updateMeetingBadge();

  list.innerHTML = "";

  meetings.forEach((m) => {
    list.innerHTML += `
<div class="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">

  <div class="flex gap-4">

    <div
      class="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0"
    >
      <i data-lucide="calendar-days"
         class="w-6 h-6 text-blue-600">
      </i>
    </div>

    <div class="flex-1">

      <h4 class="font-bold text-slate-800 text-lg">
        Fivoriana
      </h4>

      <div class="mt-2 space-y-1">

        <p class="text-blue-600 font-semibold">
          Daty : ${m.date}
        </p>

        <p class="text-emerald-600 font-semibold">
          Ora : ${m.time}
        </p>

        <p class="text-amber-600 font-semibold">
          Toerana : ${m.location}
        </p>

      </div>

      <div class="mt-3 text-slate-700">
        ${m.message}
      </div>

      <p class="text-xs text-slate-500 mt-4">
        Publié le :
        ${new Date(m.createdAt).toLocaleString()}
      </p>

    </div>
    
  </div>
${
  isAdmin
    ? `
    <button
  onclick="deleteMeeting('${m.id}')"
  class="p-2 bg-rose-100 text-rose-600 rounded-lg hover:bg-rose-600 hover:text-white transition"
  title="Supprimer"
>
  <i data-lucide="trash-2" class="w-4 h-4"></i>
</button>
`
    : ""
}
</div>
`;
  });

  lucide.createIcons();
}

function updateAnnouncementBadge() {
  const badge = document.getElementById("announcementBadge");

  const lastRead = localStorage.getItem(ANNOUNCEMENT_KEY);

  if (announcements.length && announcements[0].id !== lastRead) {
    badge.innerText = "1";
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

function updateMeetingBadge() {
  const badge = document.getElementById("meetingBadge");

  const lastRead = localStorage.getItem(MEETING_KEY);

  if (meetings.length && meetings[0].id !== lastRead) {
    badge.innerText = "1";
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}
async function deleteMeeting(id) {
  if (!confirm("Supprimer cette réunion ?")) return;

  try {
    await window.fs.deleteDoc(window.fs.doc(window.db, "meetings", id));
  } catch (e) {
    console.error(e);
  }
}

//
function showToast(type, title, message) {
  const toast = document.getElementById("toastNotification");

  document.getElementById("toastTitle").innerText = title;

  document.getElementById("toastMessage").innerText = message;

  const button = document.getElementById("toastButton");

  if (type === "announcement") {
    button.onclick = () => {
      switchTab("announcements");
      closeToast();
    };
  } else {
    button.onclick = () => {
      switchTab("meetings");
      closeToast();
    };
  }

  toast.classList.remove("hidden");

  lucide.createIcons();

  clearTimeout(toastTimeout);

  toastTimeout = setTimeout(closeToast, 5000);
}

function closeToast() {
  document.getElementById("toastNotification").classList.add("hidden");
}

//
function toggleMenu() {
  document.getElementById("mobileMenu").classList.toggle("hidden");
}

//
function closeAdminModal() {
  document.getElementById("adminModal").classList.add("hidden");

  document.getElementById("adminModal").classList.remove("flex");
}

//
function validateAdminPin() {
  const pin = document.getElementById("adminPin").value;

  if (pin === PIN_SECRET) {
    isAdmin = true;

    closeAdminModal();

    switchTab("admin");

    renderAnnouncements();

    renderMeetings();
  } else {
    document.getElementById("adminError").classList.remove("hidden");

    document.getElementById("adminPin").value = "";

    document.getElementById("adminPin").focus();
  }
}
