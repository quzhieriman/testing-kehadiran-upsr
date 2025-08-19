// =============== Firebase (optional; auto-fallback jika tak siap) ===============
let SAVE_TO_FIREBASE = false;
let app, db;

const firebaseConfig = {
  // >>> GANTIKAN nilai di bawah dengan config projek anda <<<
  apiKey: "AIzaSyCGsAee1ZBJ2n3KS-AsulAPEbOIYo0URXs",
  authDomain: "test-b8a88.firebaseapp.com",
  projectId: "test-b8a88",
  storageBucket: "test-b8a88.firebasestorage.app",
  messagingSenderId: "777117020019",
  appId: "1:777117020019:web:044091a3cfc48f4f15df06",
};

(async () => {
  try {
    // Load SDK hanya bila perlu
    const [{ initializeApp }, { getFirestore, collection, addDoc, getDocs, query, orderBy }] =
      await Promise.all([
        import("https://www.gstatic.com/firebasejs/10.12.3/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/10.12.3/firebase-firestore.js"),
      ]);

    // Jika config belum diganti (nampak YOUR_...), jangan initialize
    const looksLikePlaceholder = Object.values(firebaseConfig).some(v => String(v || "").includes("YOUR_"));
    if (looksLikePlaceholder) {
      console.warn("Firebase: config belum diisi. Menggunakan DEMO OFFLINE.");
      SAVE_TO_FIREBASE = false;
      return;
    }

    app = initializeApp(firebaseConfig);
    db = getFirestore(app);

    // Simpan helper Firestore ke global untuk digunakan kemudian
    window._fs = { collection, addDoc, getDocs, query, orderBy };
    SAVE_TO_FIREBASE = true;
    console.log("Firebase ready. Data akan disimpan ke Firestore.");
  } catch (e) {
    console.warn("Firebase tidak tersedia / gagal load. Menggunakan DEMO OFFLINE.", e);
    SAVE_TO_FIREBASE = false;
  }
})();

// =============== Data pengguna & murid (demo) ===============
const users = {
  pengawasA: {
    password: "1234",
    pusat: "Pusat UPSRA A",
    murid: [
      { nama: "Ahmad Zaki", angkaGiliran: "A001" },
      { nama: "Fatimah Zahra", angkaGiliran: "A002" },
      { nama: "Nurin Balqis", angkaGiliran: "A003" },
    ],
  },
  pengawasB: {
    password: "abcd",
    pusat: "Pusat UPSRA B",
    murid: [
      { nama: "Ali Imran", angkaGiliran: "B001" },
      { nama: "Siti Aminah", angkaGiliran: "B002" },
    ],
  },
  admin: {
    password: "admin123",
    role: "admin",
  },
};

let currentUser = null;

// =============== Utiliti tarikh (ISO & paparan tempatan) ===============
function todayISO() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`; // sesuai untuk orderBy
}
function todayLocal() {
  return new Date().toLocaleDateString("ms-MY"); // paparan untuk pengguna
}

// =============== Paparan halaman ===============
const pages = {
  login: document.getElementById("loginPage"),
  att: document.getElementById("attendancePage"),
  result: document.getElementById("resultPage"),
  admin: document.getElementById("adminPage"),
};
function showOnly(key) {
  Object.entries(pages).forEach(([k, el]) => el.classList.toggle("hidden", k !== key));
}

// =============== Event listeners selepas DOM siap ===============
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("loginBtn").addEventListener("click", onLogin);
  document.getElementById("saveBtn").addEventListener("click", onSaveAttendance);
  document.getElementById("logoutBtn1").addEventListener("click", onLogout);
  document.getElementById("logoutBtn2").addEventListener("click", onLogout);
});

// =============== Login ===============
function onLogin() {
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value.trim();
  const errorMsg = document.getElementById("loginError");

  errorMsg.textContent = "";

  if (!users[username] || users[username].password !== password) {
    errorMsg.textContent = "User atau kata laluan salah!";
    return;
  }

  currentUser = { ...users[username], username };
  if (currentUser.role === "admin") {
    showOnly("admin");
    loadAdminData();
  } else {
    document.getElementById("pusatTitle").textContent = `Senarai Murid – ${currentUser.pusat}`;
    buildAttendanceForm();
    showOnly("att");
  }
}

// =============== Bina borang kehadiran ===============
function buildAttendanceForm() {
  const form = document.getElementById("attendanceForm");
  form.innerHTML = "";
  currentUser.murid.forEach((m, i) => {
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = `
      <div>
        <div><strong>${m.nama}</strong> <span class="badge">${m.angkaGiliran}</span></div>
        <div style="font-size:13px;color:#666">Tandakan kehadiran:</div>
      </div>
      <div>
        <label style="margin-right:8px">
          <input type="radio" name="murid${i}" value="Hadir" required /> Hadir
        </label>
        <label>
          <input type="radio" name="murid${i}" value="Tidak Hadir" /> Tidak Hadir
        </label>
      </div>
    `;
    form.appendChild(row);
  });
}

// =============== Simpan kehadiran (hanya Tidak Hadir direkod) ===============
async function onSaveAttendance() {
  const form = document.getElementById("attendanceForm");
  const tbody = document.querySelector("#resultTable tbody");
  tbody.innerHTML = "";

  const tarikhISO = todayISO();
  const tarikhPaparan = todayLocal();

  const notAttend = [];

  currentUser.murid.forEach((m, i) => {
    const chosen = form.querySelector(`input[name="murid${i}"]:checked`);
    if (chosen && chosen.value === "Tidak Hadir") {
      notAttend.push(m);
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${m.nama}</td><td>${m.angkaGiliran}</td><td>${tarikhPaparan}</td>`;
      tbody.appendChild(tr);
    }
  });

  // Tiada yang tidak hadir → terus tunjuk result kosong (tiada rekod disimpan)
  if (!notAttend.length) {
    showOnly("result");
    return;
  }

  // Simpan ke Firestore (jika tersedia), jika tidak → hanya paparkan
  if (SAVE_TO_FIREBASE && window._fs && db) {
    const { collection, addDoc } = window._fs;
    try {
      // batch ringkas (satu persatu)
      for (const m of notAttend) {
        await addDoc(collection(db, "ketidakhadiran"), {
          nama: m.nama,
          angkaGiliran: m.angkaGiliran,
          pusat: currentUser.pusat,
          tarikhISO,            // utk orderBy
          tarikhPaparan,        // utk paparan
          dicatatOleh: currentUser.username,
          timestamp: Date.now() // pilihan tambahan
        });
      }
      console.log("Rekod tidak hadir disimpan ke Firestore.");
    } catch (e) {
      console.error("Gagal simpan ke Firestore. Papar offline sahaja.", e);
    }
  } else {
    console.warn("MODE OFFLINE: Firestore tidak diaktifkan. Data tidak disimpan ke cloud.");
  }

  showOnly("result");
}

// =============== Muat naik untuk Admin ===============
async function loadAdminData() {
  const tbody = document.querySelector("#adminTable tbody");
  tbody.innerHTML = "";

  if (!(SAVE_TO_FIREBASE && window._fs && db)) {
    // Offline: tiada rekod cloud
    const tr = document.createElement("tr");
    tr.innerHTML = `<td colspan="5" style="text-align:center;color:#666">Firestore tidak aktif. Tiada data untuk dipapar.</td>`;
    tbody.appendChild(tr);
    return;
  }

  const { collection, getDocs, query, orderBy } = window._fs;

  try {
    const q = query(collection(db, "ketidakhadiran"), orderBy("tarikhISO", "desc"));
    const snap = await getDocs(q);
    if (snap.empty) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td colspan="5" style="text-align:center;color:#666">Tiada rekod ketidakhadiran.</td>`;
      tbody.appendChild(tr);
      return;
    }
    snap.forEach(doc => {
      const d = doc.data();
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${d.nama || "-"}</td>
        <td>${d.angkaGiliran || "-"}</td>
        <td>${d.pusat || "-"}</td>
        <td>${d.tarikhPaparan || d.tarikhISO || "-"}</td>
        <td>${d.dicatatOleh || "-"}</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) {
    console.error("Ralat muat data admin:", e);
    const tr = document.createElement("tr");
    tr.innerHTML = `<td colspan="5" style="text-align:center;color:#b91c1c">Ralat memuat data Firestore.</td>`;
    tbody.appendChild(tr);
  }
}

// =============== Logout ===============
function onLogout() {
  currentUser = null;
  showOnly("login");
  document.getElementById("username").value = "";
  document.getElementById("password").value = "";
}
