"use client";

import React, { useState, useEffect } from "react";
import { 
  Home, Users, GraduationCap, BookOpen, PenTool, Printer, Settings, Plus, Trash2, 
  Sparkles, Download, Upload, Check, Search, Award, CheckCircle, 
  MapPin, UserCheck, ChevronRight, ChevronDown, FileText, Calendar, Edit3, ShieldAlert,
  Folder, Save, Zap, LayoutDashboard, Menu, X, LogOut
} from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from "recharts";

import { AppState, Kelas, Siswa, TujuanPembelajaran, SubdimensiKokurikuler, NilaiIntrakurikuler, NilaiKokurikuler, CatatanAnak, Kehadiran, DataSekolah, UserProfile, KategoriIntrakurikuler, LabelP5 } from "../lib/types";
import { seedData, initialKategoriIntrakurikuler } from "../lib/seed";
import { loginBgBase64 } from "../lib/loginBgData";

// Firebase Integration
import { auth, db, googleProvider, OperationType, handleFirestoreError } from "../lib/firebase";
import { 
  onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser,
  signInWithEmailAndPassword, createUserWithEmailAndPassword
} from "firebase/auth";
import { 
  collection, doc, getDoc, setDoc, deleteDoc, updateDoc, onSnapshot, writeBatch, query, where, getDocs 
} from "firebase/firestore";

import * as XLSX from "xlsx";
import dynamic from "next/dynamic";
import "react-quill-new/dist/quill.snow.css";

const ReactQuill = dynamic(() => import("react-quill-new"), { 
  ssr: false,
  loading: () => <div className="h-40 w-full animate-pulse bg-slate-100 rounded-xl border border-slate-200"></div>
});

const quillModules = {
  toolbar: [
    [{ 'header': [false] }],
    ['bold', 'italic', 'underline'],
    [{ 'list': 'ordered' }, { 'list': 'bullet' }],
    ['clean']
  ],
};

const quillFormats = [
  'header',
  'bold', 'italic', 'underline',
  'list',
];

function sanitizeForFirestore<T extends Record<string, any>>(obj: T): T {
  const out: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val !== undefined) {
      if (val !== null && typeof val === "object" && !Array.isArray(val) && Object.getPrototypeOf(val) === Object.prototype) {
        out[key] = sanitizeForFirestore(val);
      } else {
        out[key] = val;
      }
    }
  }
  return out as T;
}

const formatIndonesianDate = (dateStr: string): string => {
  if (!dateStr) return "19 Desember 2025";
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateStr)) {
    return dateStr;
  }
  const parts = dateStr.split("-");
  const year = parseInt(parts[0], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  
  const months = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni", 
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];
  
  if (monthIdx >= 0 && monthIdx < 12) {
    return `${day} ${months[monthIdx]} ${year}`;
  }
  return dateStr;
};

export default function RaportPAUD() {
  const [mounted, setMounted] = useState(false);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [dbLoading, setDbLoading] = useState<boolean>(true);
  const [allUsersList, setAllUsersList] = useState<UserProfile[]>([]);

  // Username Login States
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginTab, setLoginTab] = useState<"username" | "google">("username");

  // Admin Create Teacher Account States
  const [newTeacherNama, setNewTeacherNama] = useState("");
  const [newTeacherUsername, setNewTeacherUsername] = useState("");
  const [newTeacherPassword, setNewTeacherPassword] = useState("");
  const [newTeacherRole, setNewTeacherRole] = useState<"admin" | "guru">("guru");

  const [state, setState] = useState<AppState>({
    kelas: [],
    siswa: [],
    kategoriIntrakurikuler: initialKategoriIntrakurikuler,
    tujuanPembelajaran: [],
    subdimensiKokurikuler: [],
    labelP5: [],
    nilaiIntrakurikuler: [],
    nilaiKokurikuler: [],
    catatanAnak: [],
    kehadiran: [],
    dataSekolah: {
      namaSekolah: "",
      alamat: "",
      kepalaSekolah: "",
      logo: "",
      semester: "2 (Genap)",
      thAjaran: "2025/2026",
      tglRaport: "",
      npsn: ""
    }
  });

  const isAdmin = currentUserProfile?.role === "admin" || 
                  currentUser?.email === "kusumamijen.dmk@gmail.com" || 
                  currentUser?.email === "admin@paud.local";
  const currentUid = currentUser?.uid || null;
  const currentRole = currentUserProfile?.role || null;
  const currentEmail = (currentUser?.email || currentUserProfile?.email || "").trim().toLowerCase();
  const currentProfileName = (currentUserProfile?.nama || "").trim().toLowerCase();
  const currentProfileUsername = (currentUserProfile?.username || "").trim().toLowerCase();
  const [kelasLoaded, setKelasLoaded] = useState(false);

  const [activeTab, setActiveTab] = useState<string>("dashboard"); 
  const [isSidebarOpenOnMobile, setIsSidebarOpenOnMobile] = useState<boolean>(false);
  const [nilaiSubTab, setNilaiSubTab] = useState<string>("intra"); // intra, kokuri, catatan, kehadiran

  // Collapsible Sub-menu States
  const [isMasterDataExpanded, setIsMasterDataExpanded] = useState<boolean>(false);
  const [isPenilaianExpanded, setIsPenilaianExpanded] = useState<boolean>(false);
  const [isLaporanExpanded, setIsLaporanExpanded] = useState<boolean>(false);

  // Reference checklist / rubric guidance toggle for co-curricular assessment
  const [showKokuriRubrikRef, setShowKokuriRubrikRef] = useState<boolean>(true);

  // Master Data Search & Form temporary states
  const [searchSiswa, setSearchSiswa] = useState("");
  const [selectedKelasFilter, setSelectedKelasFilter] = useState<string>("");
  const [selectedKelasFilterIntra, setSelectedKelasFilterIntra] = useState<string>("");
  const [selectedSiswaIdIntra, setSelectedSiswaIdIntra] = useState<string>("");
  const [activeIntraCategoryTab, setActiveIntraCategoryTab] = useState<string>("");
  const [selectedKelasFilterKokuri, setSelectedKelasFilterKokuri] = useState<string>("");
  const [selectedSiswaIdKokuri, setSelectedSiswaIdKokuri] = useState<string>("");
  const [selectedKelasFilterKehadiran, setSelectedKelasFilterKehadiran] = useState<string>("");
  const [selectedSiswaIdKehadiran, setSelectedSiswaIdKehadiran] = useState<string>("");
  const [selectedSiswaIdCatatan, setSelectedSiswaIdCatatan] = useState<string>("");
  const [sourceYearImport, setSourceYearImport] = useState<string>("");
  const [importingPrevData, setImportingPrevData] = useState<boolean>(false);
  const [thAjaranDraft, setThAjaranDraft] = useState<string>("2025/2026");

  // Modals / Input toggles
  const [showAddSiswa, setShowAddSiswa] = useState(false);
  const [showAddKelas, setShowAddKelas] = useState(false);
  const [showAddTp, setShowAddTp] = useState(false);
  const [showAddSub, setShowAddSub] = useState(false);

  // Edit trackers
  const [editingSiswa, setEditingSiswa] = useState<Siswa | null>(null);
  const [editingKelas, setEditingKelas] = useState<Kelas | null>(null);

  // AI draft helpers
  const [generatingAi, setGeneratingAi] = useState<string | null>(null); // student ID
  const [generatingAiItem, setGeneratingAiItem] = useState<string | null>(null); // item ID (TP or SubId)
  const [aiPromptCustom, setAiPromptCustom] = useState("");

  // Add/Edit Siswa state
  const [siswaForm, setSiswaForm] = useState<Partial<Siswa>>({
    namaSiswa: "", nisn: "", alamat: "", namaAyah: "", pekerjaanAyah: "", namaIbu: "", pekerjaanIbu: "",
    noHp: "", tglLahir: "", tempatLahir: "", jenisKelamin: "Laki-laki", anakKe: 1, tb: "100", bb: "15", agama: "Islam", idKelas: ""
  });

  // Add/Edit Kelas state
  const [kelasForm, setKelasForm] = useState({
    namaKelas: "", waliKelas: "", nuptkNgty: "", waliKelasUid: "", waliKelasEmail: ""
  });

  // Add TP state
  const [tpForm, setTpForm] = useState({
    idKategori: "KAT-01", deskripsi: "", idKelas: "", aktivitasMetode: ""
  });

  // Add/Edit Kategori state
  const [showAddKategori, setShowAddKategori] = useState(false);
  const [editingKategori, setEditingKategori] = useState<KategoriIntrakurikuler | null>(null);
  const [kategoriForm, setKategoriForm] = useState<Partial<KategoriIntrakurikuler>>({
    namaKategori: ""
  });
  const [kategoriToDelete, setKategoriToDelete] = useState<KategoriIntrakurikuler | null>(null);
  const [editingTp, setEditingTp] = useState<TujuanPembelajaran | null>(null);
  const [tpToDelete, setTpToDelete] = useState<TujuanPembelajaran | null>(null);

  // Add Subdimensi state
  const [subForm, setSubForm] = useState({
    namaSubdimensi: "", idKelas: "", descBerkembang: "", descCakap: "", descMahir: "",
    capaian: {} as Record<string, string>
  });
  const [editingSub, setEditingSub] = useState<SubdimensiKokurikuler | null>(null);
  const [subToDelete, setSubToDelete] = useState<SubdimensiKokurikuler | null>(null);

  // Label P5 States
  const [showAddLabel, setShowAddLabel] = useState(false);
  const [editingLabel, setEditingLabel] = useState<LabelP5 | null>(null);
  const [labelForm, setLabelForm] = useState<Partial<LabelP5>>({ namaLabel: "", order: 0 });
  const [labelToDelete, setLabelToDelete] = useState<LabelP5 | null>(null);

  // Print selector
  const [printSiswaId, setPrintSiswaId] = useState<string>("");
  const [printKelasId, setPrintKelasId] = useState<string>("");

  // Custom Modals & Toasts for Admin User Management to bypass iframe prompt/alert/confirm blocking
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [kelasToDelete, setKelasToDelete] = useState<Kelas | null>(null);
  const [siswaToDelete, setSiswaToDelete] = useState<Siswa | null>(null);
  const [userToEditPassword, setUserToEditPassword] = useState<UserProfile | null>(null);
  const [newPasswordValue, setNewPasswordValue] = useState("");
  const [userToChangeRole, setUserToChangeRole] = useState<UserProfile | null>(null);
  const [targetRoleValue, setTargetRoleValue] = useState<"admin" | "guru">("guru");
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);

  const showToast = (text: string, type: "success" | "error" | "info" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const prevYearRef = React.useRef<string | null>(null);
  const prevSemRef = React.useRef<string | null>(null);

  // Initialize auth listener
  useEffect(() => {
    setMounted(true);
    
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setCurrentUser(firebaseUser);
        setDbLoading(true);

        try {
          const userDocRef = doc(db, "users", firebaseUser.uid);
          const snap = await getDoc(userDocRef);
          
          let role: "admin" | "guru" = "guru";
          let nama = firebaseUser.displayName || "Operator Guru";
          
          if (firebaseUser.email === "kusumamijen.dmk@gmail.com" || firebaseUser.email === "admin@paud.local") {
            role = "admin";
          }
          
          let profileData: UserProfile;
          if (snap.exists()) {
            profileData = snap.data() as UserProfile;
            if (role === "admin" && profileData.role !== "admin") {
              profileData = { ...profileData, role: "admin" };
            }
            setCurrentUserProfile(profileData);
          } else {
            // Check if there is a pre-created temporary account under this email in /users
            let foundTempProfile: UserProfile | null = null;
            let tempDocId: string | null = null;
            if (firebaseUser.email) {
              const q = query(collection(db, "users"), where("email", "==", firebaseUser.email));
              const qSnap = await getDocs(q);
              if (!qSnap.empty) {
                const docFound = qSnap.docs.find(d => d.id !== firebaseUser.uid);
                if (docFound) {
                  foundTempProfile = docFound.data() as UserProfile;
                  tempDocId = docFound.id;
                }
              }
            }

            if (foundTempProfile) {
              profileData = {
                ...foundTempProfile,
                uid: firebaseUser.uid,
                isCreatedInAuth: true
              };
              await setDoc(userDocRef, profileData);
              if (tempDocId) {
                try {
                  await deleteDoc(doc(db, "users", tempDocId));
                } catch (delErr) {
                  console.warn("Could not delete temporary user doc:", delErr);
                }
              }
              setCurrentUserProfile(profileData);
            } else {
              profileData = {
                uid: firebaseUser.uid,
                email: firebaseUser.email || "",
                role,
                nama
              };
              await setDoc(userDocRef, profileData);
              setCurrentUserProfile(profileData);
            }
          }

          if (profileData.role === "guru") {
            setActiveTab("dashboard");
          }
          setDbLoading(false);

        } catch (err) {
          console.error("Gagal inisialisasi profile pengguna:", err);
          setDbLoading(false);
        }
      } else {
        setCurrentUser(null);
        setCurrentUserProfile(null);
        setDbLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // Strict teacher-class ownership matching & derived scoped datasets
  const isClassOwnedByTeacher = (k: Kelas): boolean => {
    if (isAdmin) return true;
    const explicitUid = (k.waliKelasUid || "").trim();
    const explicitEmail = (k.waliKelasEmail || "").trim().toLowerCase();
    if (explicitUid || explicitEmail) {
      const matchUid = Boolean(currentUid) && explicitUid === currentUid;
      const matchTempUid = Boolean(currentProfileUsername) && explicitUid === `temp_${currentProfileUsername}`;
      const matchEmail = Boolean(currentEmail) && explicitEmail === currentEmail;
      return matchUid || matchTempUid || matchEmail;
    }
    // Backward-compatible fallback for classes not yet linked to a specific account UID/email
    const wk = (k.waliKelas || "").trim().toLowerCase();
    if (!wk) return false;
    const matchName = Boolean(currentProfileName) && (
      wk === currentProfileName ||
      (currentProfileName.length >= 3 && wk.includes(currentProfileName)) ||
      (wk.length >= 3 && currentProfileName.includes(wk))
    );
    const matchUsername = Boolean(currentProfileUsername) && (
      wk === currentProfileUsername ||
      (currentProfileUsername.length >= 3 && wk.includes(currentProfileUsername))
    );
    return matchName || matchUsername;
  };

  const visibleKelas = isAdmin ? state.kelas : state.kelas.filter(isClassOwnedByTeacher);
  const visibleKelasKey = visibleKelas.map(k => k.id).sort().join(",");
  const visibleKelasIds = new Set(visibleKelas.map(k => k.id));
  const visibleSiswa = isAdmin
    ? state.siswa
    : state.siswa.filter(s => Boolean(s.idKelas) && visibleKelasIds.has(s.idKelas));
  const visibleSiswaIds = new Set(visibleSiswa.map(s => s.id));
  const visibleTps = isAdmin
    ? state.tujuanPembelajaran
    : state.tujuanPembelajaran.filter(tp => Boolean(tp.idKelas) && visibleKelasIds.has(tp.idKelas));
  const visibleSubs = isAdmin
    ? state.subdimensiKokurikuler
    : state.subdimensiKokurikuler.filter(sub => Boolean(sub.idKelas) && visibleKelasIds.has(sub.idKelas));

  const canAccessKelas = (idKelas?: string) => isAdmin || (Boolean(idKelas) && visibleKelasIds.has(idKelas as string));
  const canAccessSiswa = (idSiswa?: string) => isAdmin || (Boolean(idSiswa) && visibleSiswaIds.has(idSiswa as string));

  // Auto-set and lock class/student filters for logged-in Guru/Teacher (strictly scoped, NO fallback to state.kelas[0])
  useEffect(() => {
    if (!currentUid) return;
    if (!isAdmin) {
      const allowedIds = visibleKelasKey ? visibleKelasKey.split(",") : [];
      if (allowedIds.length === 0) {
        setSelectedKelasFilter("");
        setSelectedKelasFilterIntra("");
        setSelectedKelasFilterKokuri("");
        setSelectedKelasFilterKehadiran("");
        setPrintKelasId("");
        setSelectedSiswaIdIntra("");
        setSelectedSiswaIdKokuri("");
        setSelectedSiswaIdCatatan("");
        setPrintSiswaId("");
        return;
      }
      const firstId = allowedIds[0];
      setSelectedKelasFilter(prev => (prev && allowedIds.includes(prev)) ? prev : firstId);
      setSelectedKelasFilterIntra(prev => {
        if (prev && allowedIds.includes(prev)) return prev;
        setSelectedSiswaIdIntra("");
        return firstId;
      });
      setSelectedKelasFilterKokuri(prev => {
        if (prev && allowedIds.includes(prev)) return prev;
        setSelectedSiswaIdKokuri("");
        return firstId;
      });
      setSelectedKelasFilterKehadiran(prev => (prev && allowedIds.includes(prev)) ? prev : firstId);
      setPrintKelasId(prev => {
        if (prev && allowedIds.includes(prev)) return prev;
        setPrintSiswaId("");
        return firstId;
      });
    }
  }, [currentUid, isAdmin, visibleKelasKey]);

  // Clear selected student if student is outside teacher's visible students
  useEffect(() => {
    if (!currentUid || isAdmin) return;
    const allowedKelasSet = new Set(visibleKelasKey ? visibleKelasKey.split(",") : []);
    const allowedSiswa = new Set(
      state.siswa.filter(s => Boolean(s.idKelas) && allowedKelasSet.has(s.idKelas)).map(s => s.id)
    );
    if (selectedSiswaIdIntra && !allowedSiswa.has(selectedSiswaIdIntra)) setSelectedSiswaIdIntra("");
    if (selectedSiswaIdKokuri && !allowedSiswa.has(selectedSiswaIdKokuri)) setSelectedSiswaIdKokuri("");
    if (selectedSiswaIdCatatan && !allowedSiswa.has(selectedSiswaIdCatatan)) setSelectedSiswaIdCatatan("");
    if (printSiswaId && !allowedSiswa.has(printSiswaId)) setPrintSiswaId("");
  }, [currentUid, isAdmin, state.siswa, visibleKelasKey, selectedSiswaIdIntra, selectedSiswaIdKokuri, selectedSiswaIdCatatan, printSiswaId]);

  // Keep draft Tahun Pelajaran synchronized with Firestore dataSekolah
  useEffect(() => {
    if (state.dataSekolah?.thAjaran) {
      setThAjaranDraft(state.dataSekolah.thAjaran);
    }
  }, [state.dataSekolah?.thAjaran]);

  // --- YEAR AND SEMESTER UTILITY HELPERS ---
  const getNormYear = () => {
    return (state.dataSekolah?.thAjaran || "2025/2026").trim().replace(/\//g, "_").replace(/\s+/g, "_");
  };

  const getNormSem = () => {
    return (state.dataSekolah?.semester || "2 (Genap)").trim().replace(/\//g, "_").replace(/\s+/g, "_");
  };

  // Helper references to clean up path creation
  const getKelasRef = (id: string) => doc(db, "tahun_pelajaran", getNormYear(), "kelas", id);
  const getSiswaRef = (id: string) => doc(db, "tahun_pelajaran", getNormYear(), "siswa", id);
  const getTpRef = (id: string) => doc(db, "tahun_pelajaran", getNormYear(), "tujuanPembelajaran", id);
  const getSubdimensiRef = (id: string) => doc(db, "tahun_pelajaran", getNormYear(), "subdimensiKokurikuler", id);

  const getNilaiIntraRef = (idSiswa: string, idTp: string) => doc(db, "tahun_pelajaran", getNormYear(), "semester", getNormSem(), "nilaiIntrakurikuler", `${idSiswa}_${idTp}`);
  const getNilaiKokuriRef = (idSiswa: string, idSubdimensi: string) => doc(db, "tahun_pelajaran", getNormYear(), "semester", getNormSem(), "nilaiKokurikuler", `${idSiswa}_${idSubdimensi}`);
  const getCatatanRef = (idSiswa: string) => doc(db, "tahun_pelajaran", getNormYear(), "semester", getNormSem(), "catatanAnak", idSiswa);
  const getKehadiranRef = (idSiswa: string) => doc(db, "tahun_pelajaran", getNormYear(), "semester", getNormSem(), "kehadiran", idSiswa);

  // 2a. Real-time Firestore synchronized listeners (Global configurations)
  useEffect(() => {
    if (!currentUid || !currentRole) return;

    let unsubscribeUsers = () => {};
    if (isAdmin) {
      unsubscribeUsers = onSnapshot(collection(db, "users"), (snapshot) => {
        const uList: UserProfile[] = [];
        snapshot.forEach((doc) => {
          uList.push(doc.data() as UserProfile);
        });
        setAllUsersList(uList);
      }, (error) => {
        console.error("Users list listener failed: ", error);
      });
    }

    const unmKategoriIntra = onSnapshot(collection(db, "kategoriIntrakurikuler"), async (snap) => {
      const items: KategoriIntrakurikuler[] = [];
      snap.forEach((doc) => items.push(doc.data() as KategoriIntrakurikuler));
      
      if (items.length === 0 && !snap.metadata.fromCache && isAdmin) {
        for (const kat of initialKategoriIntrakurikuler) {
          await setDoc(doc(db, "kategoriIntrakurikuler", kat.id), kat);
        }
      }
      
      setState(prev => ({ ...prev, kategoriIntrakurikuler: items.length > 0 ? items : initialKategoriIntrakurikuler }));
    }, (error) => handleFirestoreError(error, OperationType.LIST, "kategoriIntrakurikuler"));

    const unmLabelP5 = onSnapshot(collection(db, "labelP5"), async (snap) => {
      const items: LabelP5[] = [];
      snap.forEach((doc) => items.push(doc.data() as LabelP5));
      
      if (items.length === 0 && !snap.metadata.fromCache && isAdmin) {
        const defaultLabels = [
          { id: "L-01", namaLabel: "Berkembang", order: 1 },
          { id: "L-02", namaLabel: "Cakap", order: 2 },
          { id: "L-03", namaLabel: "Mahir", order: 3 },
        ];
        for (const lbl of defaultLabels) {
          await setDoc(doc(db, "labelP5", lbl.id), lbl);
        }
      }
      
      setState(prev => ({ ...prev, labelP5: items.sort((a,b) => a.order - b.order) }));
    }, (error) => handleFirestoreError(error, OperationType.LIST, "labelP5"));

    const unmDataSekolah = onSnapshot(collection(db, "dataSekolah"), (snap) => {
      let ds: DataSekolah = {
        namaSekolah: "",
        alamat: "",
        kepalaSekolah: "",
        logo: "",
        semester: "2 (Genap)",
        thAjaran: "2025/2026",
        tglRaport: ""
      };
      snap.forEach((doc) => {
        if (doc.id === "default") {
          ds = doc.data() as DataSekolah;
        }
      });
      if (!ds.namaSekolah) {
        ds = seedData.dataSekolah;
        if (isAdmin) {
          setDoc(doc(db, "dataSekolah", "default"), sanitizeForFirestore(seedData.dataSekolah)).catch(e => console.error(e));
        }
      }
      setState(prev => ({ ...prev, dataSekolah: ds }));
    }, (error) => handleFirestoreError(error, OperationType.LIST, "dataSekolah"));

    return () => {
      unsubscribeUsers();
      unmKategoriIntra();
      unmLabelP5();
      unmDataSekolah();
    };
  }, [currentUid, currentRole, isAdmin]);

  // 2b. Listen to yearly-scoped curriculum & classes (required first to determine teacher class ownership)
  useEffect(() => {
    if (!currentUid || !currentRole) return;
    
    const thAjaran = (state.dataSekolah.thAjaran || "").trim();
    if (!thAjaran) {
      setKelasLoaded(true);
      setDbLoading(false);
      return;
    }

    const normYear = thAjaran.replace(/\//g, "_").replace(/\s+/g, "_");
    setKelasLoaded(false);

    if (prevYearRef.current !== normYear) {
      setState(prev => ({ 
        ...prev, 
        kelas: [], 
        siswa: [], 
        tujuanPembelajaran: [], 
        subdimensiKokurikuler: [], 
        nilaiIntrakurikuler: [], 
        nilaiKokurikuler: [], 
        catatanAnak: [], 
        kehadiran: [] 
      }));
    }
    prevYearRef.current = normYear;

    const kCol = collection(db, "tahun_pelajaran", normYear, "kelas");
    const tpCol = collection(db, "tahun_pelajaran", normYear, "tujuanPembelajaran");
    const subCol = collection(db, "tahun_pelajaran", normYear, "subdimensiKokurikuler");

    const unmKelas = onSnapshot(kCol, (snap) => {
      const items: Kelas[] = [];
      snap.forEach((doc) => items.push(doc.data() as Kelas));
      setState(prev => ({ ...prev, kelas: items }));
      setKelasLoaded(true);
      
      if (isAdmin && items.length > 0) {
        setSelectedKelasFilter(prev => prev || items[0].id);
        setSelectedKelasFilterIntra(prev => prev || items[0].id);
        setSelectedKelasFilterKokuri(prev => prev || items[0].id);
        setPrintKelasId(prev => prev || items[0].id);
      }
    }, (error) => handleFirestoreError(error, OperationType.LIST, `tahun_pelajaran/${normYear}/kelas`));

    const unmTp = onSnapshot(tpCol, (snap) => {
      const items: TujuanPembelajaran[] = [];
      snap.forEach((doc) => items.push(doc.data() as TujuanPembelajaran));
      setState(prev => ({ ...prev, tujuanPembelajaran: items }));
    }, (error) => handleFirestoreError(error, OperationType.LIST, `tahun_pelajaran/${normYear}/tujuanPembelajaran`));

    const unmSub = onSnapshot(subCol, (snap) => {
      const items: SubdimensiKokurikuler[] = [];
      snap.forEach((doc) => items.push(doc.data() as SubdimensiKokurikuler));
      setState(prev => ({ ...prev, subdimensiKokurikuler: items }));
    }, (error) => handleFirestoreError(error, OperationType.LIST, `tahun_pelajaran/${normYear}/subdimensiKokurikuler`));

    return () => {
      unmKelas();
      unmTp();
      unmSub();
    };
  }, [currentUid, currentRole, isAdmin, state.dataSekolah.thAjaran]);

  // 2c. Listen to siswa & semester-scoped grading collections, strictly scoped by teacher's assigned classes
  useEffect(() => {
    if (!currentUid || !currentRole || !kelasLoaded) return;

    const thAjaran = (state.dataSekolah.thAjaran || "").trim();
    const semester = (state.dataSekolah.semester || "").trim();
    if (!thAjaran) {
      setDbLoading(false);
      return;
    }

    const normYear = thAjaran.replace(/\//g, "_").replace(/\s+/g, "_");
    const normSem = (semester || "2_Genap").replace(/\//g, "_").replace(/\s+/g, "_");

    if (prevSemRef.current !== normSem) {
      setState(prev => ({ 
        ...prev, 
        nilaiIntrakurikuler: [], 
        nilaiKokurikuler: [], 
        catatanAnak: [], 
        kehadiran: [] 
      }));
    }
    prevSemRef.current = normSem;

    const allowedClassIds = visibleKelasKey ? visibleKelasKey.split(",") : [];
    if (!isAdmin && allowedClassIds.length === 0) {
      // Teacher is not assigned to any class: do not fetch any students or grades
      setState(prev => ({
        ...prev,
        siswa: [],
        nilaiIntrakurikuler: [],
        nilaiKokurikuler: [],
        catatanAnak: [],
        kehadiran: []
      }));
      setDbLoading(false);
      return;
    }

    const sCol = collection(db, "tahun_pelajaran", normYear, "siswa");
    const sQuery = (!isAdmin && allowedClassIds.length <= 30)
      ? query(sCol, where("idKelas", "in", allowedClassIds))
      : sCol;

    const niCol = collection(db, "tahun_pelajaran", normYear, "semester", normSem, "nilaiIntrakurikuler");
    const nkCol = collection(db, "tahun_pelajaran", normYear, "semester", normSem, "nilaiKokurikuler");
    const cCol = collection(db, "tahun_pelajaran", normYear, "semester", normSem, "catatanAnak");
    const khCol = collection(db, "tahun_pelajaran", normYear, "semester", normSem, "kehadiran");

    const unmSiswa = onSnapshot(sQuery, (snap) => {
      const items: Siswa[] = [];
      snap.forEach((doc) => {
        const d = doc.data() as Siswa;
        if (isAdmin || (Boolean(d.idKelas) && allowedClassIds.includes(d.idKelas))) {
          items.push(d);
        }
      });
      setState(prev => ({ ...prev, siswa: items }));
    }, (error) => handleFirestoreError(error, OperationType.LIST, `tahun_pelajaran/${normYear}/siswa`));

    const unmNilaiIntra = onSnapshot(niCol, (snap) => {
      const items: NilaiIntrakurikuler[] = [];
      snap.forEach((doc) => items.push(doc.data() as NilaiIntrakurikuler));
      setState(prev => ({ ...prev, nilaiIntrakurikuler: items }));
    }, (error) => handleFirestoreError(error, OperationType.LIST, `tahun_pelajaran/${normYear}/semester/${normSem}/nilaiIntrakurikuler`));

    const unmNilaiKokuri = onSnapshot(nkCol, (snap) => {
      const items: NilaiKokurikuler[] = [];
      snap.forEach((doc) => items.push(doc.data() as NilaiKokurikuler));
      setState(prev => ({ ...prev, nilaiKokurikuler: items }));
    }, (error) => handleFirestoreError(error, OperationType.LIST, `tahun_pelajaran/${normYear}/semester/${normSem}/nilaiKokurikuler`));

    const unmCatatan = onSnapshot(cCol, (snap) => {
      const items: CatatanAnak[] = [];
      snap.forEach((doc) => items.push(doc.data() as CatatanAnak));
      setState(prev => ({ ...prev, catatanAnak: items }));
    }, (error) => handleFirestoreError(error, OperationType.LIST, `tahun_pelajaran/${normYear}/semester/${normSem}/catatanAnak`));

    const unmKehadiran = onSnapshot(khCol, (snap) => {
      const items: Kehadiran[] = [];
      snap.forEach((doc) => items.push(doc.data() as Kehadiran));
      setState(prev => ({ ...prev, kehadiran: items }));
      setDbLoading(false);
    }, (error) => handleFirestoreError(error, OperationType.LIST, `tahun_pelajaran/${normYear}/semester/${normSem}/kehadiran`));

    return () => {
      unmSiswa();
      unmNilaiIntra();
      unmNilaiKokuri();
      unmCatatan();
      unmKehadiran();
    };
  }, [currentUid, currentRole, isAdmin, kelasLoaded, state.dataSekolah.thAjaran, state.dataSekolah.semester, visibleKelasKey]);

  // Seeding Template data to initial empty firestore DB
  const handleSeedDatabase = async () => {
    if (!isAdmin) {
      showToast("Hanya Admin yang dapat menginisialisasi database template!", "error");
      return;
    }

    setDbLoading(true);
    try {
      await setDoc(doc(db, "dataSekolah", "default"), sanitizeForFirestore(seedData.dataSekolah));

      for (const k of seedData.kelas) {
        await setDoc(getKelasRef(k.id), sanitizeForFirestore(k));
      }
      for (const s of seedData.siswa) {
        await setDoc(getSiswaRef(s.id), sanitizeForFirestore(s));
      }
      for (const tp of seedData.tujuanPembelajaran) {
        await setDoc(getTpRef(tp.id), sanitizeForFirestore(tp));
      }
      for (const sub of seedData.subdimensiKokurikuler) {
        await setDoc(getSubdimensiRef(sub.id), sanitizeForFirestore(sub));
      }
      for (const ni of seedData.nilaiIntrakurikuler) {
        await setDoc(getNilaiIntraRef(ni.idSiswa, ni.idTp), sanitizeForFirestore(ni));
      }
      for (const nk of seedData.nilaiKokurikuler) {
        await setDoc(getNilaiKokuriRef(nk.idSiswa, nk.idSubdimensi), sanitizeForFirestore(nk));
      }
      for (const kat of seedData.kategoriIntrakurikuler) {
        await setDoc(doc(db, "kategoriIntrakurikuler", kat.id), sanitizeForFirestore(kat));
      }
      for (const c of seedData.catatanAnak) {
        await setDoc(getCatatanRef(c.idSiswa), sanitizeForFirestore(c));
      }
      for (const kh of seedData.kehadiran) {
        await setDoc(getKehadiranRef(kh.idSiswa), sanitizeForFirestore(kh));
      }

      showToast("Inisialisasi database template sukses!", "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal melakukan semai template database: " + (err instanceof Error ? err.message : String(err)), "error");
    } finally {
      setDbLoading(false);
    }
  };

  // --- ACTIONS: AUTHENTICATION & LOGIN ---
  const handleUsernameLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginUsername || !loginPassword) {
      setLoginError("Nama pengguna dan kata sandi harus diisi.");
      return;
    }
    if (loginPassword.length < 6) {
      setLoginError("Kata sandi minimal harus 6 karakter.");
      return;
    }

    setLoginLoading(true);
    setLoginError("");

    try {
      const formattedUsername = loginUsername.trim().toLowerCase();
      const email = `${formattedUsername}@paud.local`;

      // 1. Check if admin exists in database, otherwise auto-seed first account for ease of access
      let adminExists = false;
      try {
        const uDoc = await getDoc(doc(db, "users", "admin_anchor"));
        if (uDoc.exists()) {
          adminExists = true;
        }
      } catch (err) {
        console.log("Checking admin anchor failed, might be empty", err);
      }

      // Create initial administrator instantly on demand if not found yet
      if (formattedUsername === "admin" && !adminExists) {
        try {
          const authResult = await createUserWithEmailAndPassword(auth, "admin@paud.local", loginPassword);
          await setDoc(doc(db, "users", authResult.user.uid), {
            uid: authResult.user.uid,
            email: "admin@paud.local",
            role: "admin",
            nama: "Admin Utama",
            username: "admin",
            password: loginPassword,
            isCreatedInAuth: true
          });
          await setDoc(doc(db, "users", "admin_anchor"), { exists: true });
          setLoginLoading(false);
          return;
        } catch (authErr: any) {
          if (authErr.code !== "auth/email-already-in-use") {
            throw authErr;
          }
        }
      }

      // 2. Direct authentication first; fallback to specific temp doc check if account has not been lazy-created in Auth yet
      let loginSuccess = false;
      try {
        await signInWithEmailAndPassword(auth, email, loginPassword);
        loginSuccess = true;
      } catch (authErr: any) {
        // If the account has not been lazy-created inside Auth yet, we look for a specific 'temp_<username>' document
        if (authErr.code === "auth/user-not-found" || authErr.code === "auth/invalid-credential" || authErr.code === "auth/wrong-password") {
          const tempDocRef = doc(db, "users", `temp_${formattedUsername}`);
          const tempSnap = await getDoc(tempDocRef);

          if (tempSnap.exists()) {
            const userData = tempSnap.data() as UserProfile;
            if (userData.password === loginPassword) {
              // Lazy-create the user in Firebase Auth
              const authResult = await createUserWithEmailAndPassword(auth, email, loginPassword);
              const realUid = authResult.user.uid;

              await setDoc(doc(db, "users", realUid), {
                ...userData,
                uid: realUid,
                isCreatedInAuth: true
              });

              try {
                await deleteDoc(tempDocRef);
              } catch (delErr) {
                console.warn("Non-blocking delete temp user doc failed:", delErr);
              }

              loginSuccess = true;
            } else {
              setLoginError("Kata sandi salah. Silakan coba lagi.");
              setLoginLoading(false);
              return;
            }
          } else {
            setLoginError("Nama pengguna belum terdaftar. Silakan hubungi Admin Sekolah.");
            setLoginLoading(false);
            return;
          }
        } else {
          throw authErr;
        }
      }
    } catch (e: any) {
      console.error(e);
      let errMsg = "Masuk gagal: ";
      if (e.code === "auth/invalid-credential" || e.code === "auth/wrong-password") {
        errMsg += "Kombinasi nama pengguna/sandi salah.";
      } else {
        errMsg += e.message || String(e);
      }
      setLoginError(errMsg);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleCreateTeacherAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast("Akses Ditolak: Hanya Admin yang dapat menambahkan akun baru!", "error");
      return;
    }
    if (!newTeacherNama || !newTeacherUsername || !newTeacherPassword) {
      showToast("Mohon lengkapi seluruh kolom formulir!", "error");
      return;
    }
    if (newTeacherPassword.length < 6) {
      showToast("Eror: Kata sandi minimal harus terdiri dari 6 karakter!", "error");
      return;
    }

    const cleanUsername = newTeacherUsername.trim().toLowerCase();
    if (cleanUsername.includes(" ")) {
      showToast("Eror: Nama pengguna tidak boleh memiliki spasi!", "error");
      return;
    }

    // Check pre-existence
    const isDuplicate = allUsersList.some(u => u.username === cleanUsername || u.email === `${cleanUsername}@paud.local`);
    if (isDuplicate) {
      showToast("Eror: Nama pengguna tersebut sudah terdaftar! Pilih nama pengguna lain.", "error");
      return;
    }

    try {
      const tempId = `temp_${cleanUsername}`;
      await setDoc(doc(db, "users", tempId), {
        uid: tempId,
        nama: newTeacherNama,
        username: cleanUsername,
        password: newTeacherPassword,
        role: newTeacherRole,
        email: `${cleanUsername}@paud.local`,
        isCreatedInAuth: false
      });

      showToast(`Sukses menambahkan akun ${newTeacherNama} (${cleanUsername})!`, "success");
      
      setNewTeacherNama("");
      setNewTeacherUsername("");
      setNewTeacherPassword("");
      setNewTeacherRole("guru");
    } catch (err) {
      showToast("Gagal menambahkan pengguna baru: " + (err instanceof Error ? err.message : String(err)), "error");
    }
  };

  // Custom Modal/Dialog operations
  const handleConfirmDelete = async () => {
    if (!userToDelete) return;
    try {
      await deleteDoc(doc(db, "users", userToDelete.uid));
      showToast(`Berhasil menghapus akun ${userToDelete.nama}!`, "success");
      setUserToDelete(null);
    } catch (e) {
      showToast("Gagal menghapus pengguna: " + (e instanceof Error ? e.message : String(e)), "error");
    }
  };

  const handleConfirmEditPassword = async () => {
    if (!userToEditPassword) return;
    if (newPasswordValue.length < 6) {
      showToast("Gagal: Kata sandi minimal harus terdiri dari 6 karakter!", "error");
      return;
    }
    try {
      await setDoc(doc(db, "users", userToEditPassword.uid), { ...userToEditPassword, password: newPasswordValue });
      showToast(`Berhasil memperbarui kata sandi untuk ${userToEditPassword.nama}!`, "success");
      setUserToEditPassword(null);
      setNewPasswordValue("");
    } catch (e) {
      showToast("Gagal merubah password: " + (e instanceof Error ? e.message : String(e)), "error");
    }
  };

  const handleConfirmChangeRole = async () => {
    if (!userToChangeRole) return;
    try {
      await setDoc(doc(db, "users", userToChangeRole.uid), { ...userToChangeRole, role: targetRoleValue });
      showToast(`Berhasil memperbarui peran ${userToChangeRole.nama} menjadi ${targetRoleValue.toUpperCase()}!`, "success");
      setUserToChangeRole(null);
    } catch (e) {
      showToast("Gagal mengubah peran: " + (e instanceof Error ? e.message : String(e)), "error");
    }
  };

  if (!mounted) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-neutral-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-neutral-500 font-medium">Memuat Aplikasi Raport PAUD...</p>
        </div>
      </div>
    );
  }


  // --- ACTIONS: KELAS ---
  const handleSaveKelas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kelasForm.namaKelas) return;

    if (!isAdmin) {
      showToast("Akses Ditolak: Hanya Admin yang dapat mengelola data Kelas!", "error");
      return;
    }

    try {
      if (editingKelas) {
        const docRef = getKelasRef(editingKelas.id);
        await setDoc(docRef, sanitizeForFirestore({
          ...editingKelas,
          ...kelasForm,
          waliKelasUid: kelasForm.waliKelasUid || "",
          waliKelasEmail: (kelasForm.waliKelasEmail || "").trim().toLowerCase()
        }));
        setEditingKelas(null);
      } else {
        const id = "K-" + Date.now();
        const docRef = getKelasRef(id);
        const newK: Kelas = {
          id,
          namaKelas: kelasForm.namaKelas,
          waliKelas: kelasForm.waliKelas,
          nuptkNgty: kelasForm.nuptkNgty,
          waliKelasUid: kelasForm.waliKelasUid || "",
          waliKelasEmail: (kelasForm.waliKelasEmail || "").trim().toLowerCase()
        };
        await setDoc(docRef, sanitizeForFirestore(newK));
      }
      setKelasForm({ namaKelas: "", waliKelas: "", nuptkNgty: "", waliKelasUid: "", waliKelasEmail: "" });
      setShowAddKelas(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "kelas");
    }
  };

  const handleDeleteKelas = async (id: string) => {
    if (!isAdmin) {
      showToast("Akses Ditolak: Hanya Admin yang dapat menghapus data Kelas!", "error");
      return;
    }
    const targetKelas = state.kelas.find(k => k.id === id);
    if (!targetKelas) return;
    setKelasToDelete(targetKelas);
  };

  const confirmDeleteKelas = async () => {
    if (!kelasToDelete) return;
    try {
      await deleteDoc(getKelasRef(kelasToDelete.id));
      const studentsToCleanup = state.siswa.filter(s => s.idKelas === kelasToDelete.id);
      for (const student of studentsToCleanup) {
        await updateDoc(getSiswaRef(student.id), { idKelas: "" });
      }
      showToast(`Kelas ${kelasToDelete.namaKelas} berhasil dihapus!`, "success");
      setKelasToDelete(null);
    } catch (err: any) {
      handleFirestoreError(err, OperationType.DELETE, `kelas/${kelasToDelete.id}`);
      setKelasToDelete(null);
    }
  };

  // --- ACTIONS: SISWA ---
  const handleExportSiswa = () => {
    const dataToExport = visibleSiswa.map(s => {
      const kelas = state.kelas.find(k => k.id === s.idKelas);
      return {
        "ID Siswa (Biarkan kosong jika baru)": s.id,
        "Nama Siswa": s.namaSiswa,
        "NISN": s.nisn,
        "Alamat": s.alamat,
        "Nama Ayah": s.namaAyah,
        "Pekerjaan Ayah": s.pekerjaanAyah,
        "Nama Ibu": s.namaIbu,
        "Pekerjaan Ibu": s.pekerjaanIbu,
        "No HP": s.noHp,
        "Tgl Lahir (YYYY-MM-DD)": s.tglLahir,
        "Tempat Lahir": s.tempatLahir,
        "Jenis Kelamin": s.jenisKelamin,
        "Anak Ke": s.anakKe,
        "Tinggi Badan": s.tb,
        "Berat Badan": s.bb,
        "Agama": s.agama,
        "ID Kelas": s.idKelas,
        "Nama Kelas (Info)": kelas?.namaKelas || "",
      };
    });

    if (dataToExport.length === 0) {
      const defaultKelas = visibleKelas[0];
      dataToExport.push({
        "ID Siswa (Biarkan kosong jika baru)": "",
        "Nama Siswa": "Contoh Nama",
        "NISN": "1234567890123456",
        "Alamat": "Jl. Contoh",
        "Nama Ayah": "Budi",
        "Pekerjaan Ayah": "Wiraswasta",
        "Nama Ibu": "Rina",
        "Pekerjaan Ibu": "Guru",
        "No HP": "08123456789",
        "Tgl Lahir (YYYY-MM-DD)": "2020-01-01",
        "Tempat Lahir": "Kota A",
        "Jenis Kelamin": "Laki-laki",
        "Anak Ke": 1,
        "Tinggi Badan": "100",
        "Berat Badan": "15",
        "Agama": "Islam",
        "ID Kelas": defaultKelas?.id || "",
        "Nama Kelas (Info)": defaultKelas?.namaKelas || "Nama Kelas",
      });
    }

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "DataSiswa");
    XLSX.writeFile(wb, "Template_Data_Siswa.xlsx");
    
    showToast("Template Excel berhasil diunduh.", "success");
  };

  const handleImportSiswa = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isAdmin && visibleKelas.length === 0) {
      showToast("Akun Anda belum ditautkan ke kelas manapun. Hubungi Admin untuk menautkan kelas Anda.", "error");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: "array" });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[];

      let countNew = 0;
      let countUpdate = 0;
      let countSkipped = 0;

      for (const row of jsonData) {
        if (!row["Nama Siswa"]) continue;

        const rawIdSiswa = row["ID Siswa (Biarkan kosong jika baru)"];
        const existsInSchool = !!rawIdSiswa && state.siswa.some(s => s.id === String(rawIdSiswa));
        const isUpdate = !!rawIdSiswa && visibleSiswa.some(s => s.id === String(rawIdSiswa));

        if (existsInSchool && !isUpdate) {
          countSkipped++;
          continue;
        }

        let idKelas = row["ID Kelas"] ? String(row["ID Kelas"]).trim() : "";
        if (!idKelas && visibleKelas.length > 0) {
          idKelas = selectedKelasFilter || visibleKelas[0].id;
        }

        if (!canAccessKelas(idKelas)) {
          countSkipped++;
          continue;
        }

        const newId = isUpdate ? String(rawIdSiswa) : `siswa-${Date.now()}-${Math.floor(Math.random()*1000)}`;

        const newS: Siswa = {
          id: newId,
          namaSiswa: String(row["Nama Siswa"] || ""),
          nisn: String(row["NISN"] || ""),
          alamat: String(row["Alamat"] || ""),
          namaAyah: String(row["Nama Ayah"] || ""),
          pekerjaanAyah: String(row["Pekerjaan Ayah"] || ""),
          namaIbu: String(row["Nama Ibu"] || ""),
          pekerjaanIbu: String(row["Pekerjaan Ibu"] || ""),
          noHp: String(row["No HP"] || ""),
          tglLahir: String(row["Tgl Lahir (YYYY-MM-DD)"] || row["Tgl Lahir"] || ""),
          tempatLahir: String(row["Tempat Lahir"] || ""),
          jenisKelamin: String(row["Jenis Kelamin"] || "Laki-laki"),
          anakKe: Number(row["Anak Ke"]) || 1,
          tb: String(row["Tinggi Badan"] || ""),
          bb: String(row["Berat Badan"] || ""),
          agama: String(row["Agama"] || ""),
          idKelas: String(idKelas || ""),
        };

        const docRef = getSiswaRef(newId);
        await setDoc(docRef, sanitizeForFirestore(newS));

        if (!isUpdate) {
          const attRef = getKehadiranRef(newId);
          await setDoc(attRef, { idSiswa: newId, sakit: 0, ijin: 0, tanpaKet: 0 });
        }

        if (isUpdate) countUpdate++;
        else countNew++;
      }
      
      const skipMsg = countSkipped > 0 ? ` (${countSkipped} dilewati karena bukan kelas Anda)` : "";
      showToast(`Import selesai: ${countNew} data baru, ${countUpdate} diupdate.${skipMsg}`, countSkipped > 0 && countNew === 0 && countUpdate === 0 ? "error" : "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal mengimpor file Excel", "error");
    }

    if (fileInputRef.current) {
        fileInputRef.current.value = "";
    }
  };

  const handleSaveSiswa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siswaForm.namaSiswa || !siswaForm.idKelas) {
      showToast("Nama siswa dan Kelas wajib dipilih!", "error");
      return;
    }

    if (!canAccessKelas(siswaForm.idKelas)) {
      showToast("Akses Ditolak: Anda hanya dapat mendaftarkan/mengubah siswa di kelas Anda sendiri!", "error");
      return;
    }

    if (editingSiswa && !canAccessSiswa(editingSiswa.id)) {
      showToast("Akses Ditolak: Siswa ini bukan berada di kelas Anda!", "error");
      return;
    }

    try {
      if (editingSiswa) {
        const docRef = getSiswaRef(editingSiswa.id);
        await setDoc(docRef, sanitizeForFirestore({ ...editingSiswa, ...(siswaForm as Siswa) }));
        setEditingSiswa(null);
      } else {
        const id = "S-" + Date.now();
        const docRef = getSiswaRef(id);
        const newS: Siswa = {
          id,
          namaSiswa: siswaForm.namaSiswa || "",
          nisn: siswaForm.nisn || "-",
          alamat: siswaForm.alamat || "-",
          namaAyah: siswaForm.namaAyah || "-",
          pekerjaanAyah: siswaForm.pekerjaanAyah || "-",
          namaIbu: siswaForm.namaIbu || "-",
          pekerjaanIbu: siswaForm.pekerjaanIbu || "-",
          noHp: siswaForm.noHp || "-",
          tglLahir: siswaForm.tglLahir || "",
          tempatLahir: siswaForm.tempatLahir || "",
          jenisKelamin: siswaForm.jenisKelamin || "Laki-laki",
          anakKe: Number(siswaForm.anakKe) || 1,
          tb: siswaForm.tb || "100",
          bb: siswaForm.bb || "15",
          agama: siswaForm.agama || "Islam",
          idKelas: siswaForm.idKelas || ""
        };
        await setDoc(docRef, sanitizeForFirestore(newS));

        const attRef = getKehadiranRef(id);
        await setDoc(attRef, { idSiswa: id, sakit: 0, ijin: 0, tanpaKet: 0 });
      }

      setSiswaForm({
        namaSiswa: "", nisn: "", alamat: "", namaAyah: "", pekerjaanAyah: "", namaIbu: "", pekerjaanIbu: "",
        noHp: "", tglLahir: "", tempatLahir: "", jenisKelamin: "Laki-laki", anakKe: 1, tb: "100", bb: "15", agama: "Islam", idKelas: ""
      });
      setShowAddSiswa(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "siswa");
    }
  };

  const handleConfirmDeleteSiswa = async () => {
    if (!siswaToDelete) return;
    const id = siswaToDelete.id;
    if (!canAccessSiswa(id)) {
      showToast("Akses Ditolak: Anda hanya dapat menghapus siswa di kelas Anda sendiri!", "error");
      setSiswaToDelete(null);
      return;
    }
    try {
      // Delete child grading records BEFORE deleting siswa so security rules can verify class ownership
      const relatedIntra = state.nilaiIntrakurikuler.filter(n => n.idSiswa === id);
      for (const item of relatedIntra) {
        await deleteDoc(getNilaiIntraRef(id, item.idTp));
      }
      const relatedKokuri = state.nilaiKokurikuler.filter(n => n.idSiswa === id);
      for (const item of relatedKokuri) {
        await deleteDoc(getNilaiKokuriRef(id, item.idSubdimensi));
      }
      await deleteDoc(getCatatanRef(id));
      await deleteDoc(getKehadiranRef(id));
      await deleteDoc(getSiswaRef(id));

      if (printSiswaId === id) setPrintSiswaId("");
      showToast(`Berhasil menghapus data siswa ${siswaToDelete.namaSiswa}!`, "success");
      setSiswaToDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `siswa/${id}`);
      showToast("Gagal menghapus siswa: " + (err instanceof Error ? err.message : String(err)), "error");
    }
  };

  // --- ACTIONS: KATEGORI INTRA ---
  const handleSaveKategori = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kategoriForm.namaKategori) {
      showToast("Nama Kategori wajib diisi", "error");
      return;
    }

    if (!isAdmin) {
      showToast("Akses Ditolak: Hanya Admin yang dapat mengelola Kategori Intrakurikuler.", "error");
      return;
    }

    try {
      if (editingKategori) {
        const docRef = doc(db, "kategoriIntrakurikuler", editingKategori.id);
        await updateDoc(docRef, sanitizeForFirestore(kategoriForm));
        showToast("Berhasil update kategori", "success");
      } else {
        const id = "KAT-" + Date.now();
        const docRef = doc(db, "kategoriIntrakurikuler", id);
        const newKat: KategoriIntrakurikuler = {
          id,
          namaKategori: kategoriForm.namaKategori,
        };
        await setDoc(docRef, sanitizeForFirestore(newKat));
        showToast("Berhasil menambah kategori", "success");
      }
      setKategoriForm({ namaKategori: "" });
      setShowAddKategori(false);
      setEditingKategori(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "kategoriIntrakurikuler");
    }
  };

  const handleConfirmDeleteKategori = async () => {
    if (!kategoriToDelete) return;
    try {
      const id = kategoriToDelete.id;
      await deleteDoc(doc(db, "kategoriIntrakurikuler", id));

      const relatedTp = state.tujuanPembelajaran.filter(tp => tp.idKategori === id);
      for (const item of relatedTp) {
        await deleteDoc(getTpRef(item.id));
        const relatedNilai = state.nilaiIntrakurikuler.filter(n => n.idTp === item.id);
        for (const n of relatedNilai) {
          await deleteDoc(getNilaiIntraRef(n.idSiswa, item.id));
        }
      }

      showToast(`Berhasil menghapus kategori ${kategoriToDelete.namaKategori}!`, "success");
      setKategoriToDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `kategoriIntrakurikuler/${kategoriToDelete?.id}`);
    }
  };

  // --- ACTIONS: INTRA ---
  const handleAddTp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tpForm.deskripsi || !tpForm.idKelas) return;

    if (!isAdmin) {
      showToast("Akses Ditolak: Hanya Admin yang dapat mengelola butir Tujuan Pembelajaran!", "error");
      return;
    }

    try {
      if (editingTp) {
        const updatedTp: TujuanPembelajaran = {
          ...editingTp,
          idKategori: tpForm.idKategori,
          deskripsi: tpForm.deskripsi,
          idKelas: tpForm.idKelas,
          aktivitasMetode: tpForm.aktivitasMetode || ""
        };
        await setDoc(getTpRef(editingTp.id), sanitizeForFirestore(updatedTp));
        showToast("Berhasil mengubah Tujuan Pembelajaran (TP)!", "success");
        setEditingTp(null);
      } else {
        const id = "TP-" + Date.now();
        const newTp: TujuanPembelajaran = {
          id,
          idKategori: tpForm.idKategori,
          deskripsi: tpForm.deskripsi,
          idKelas: tpForm.idKelas,
          aktivitasMetode: tpForm.aktivitasMetode || ""
        };
        await setDoc(getTpRef(id), sanitizeForFirestore(newTp));
        showToast("Berhasil menambahkan Tujuan Pembelajaran (TP)!", "success");
      }
      setTpForm({ ...tpForm, deskripsi: "", aktivitasMetode: "" });
      setShowAddTp(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "tujuanPembelajaran");
    }
  };

  const handleDeleteTp = (tp: TujuanPembelajaran) => {
    if (!isAdmin) {
      showToast("Akses Ditolak: Hanya Admin yang dapat menghapus butir Tujuan Pembelajaran!", "error");
      return;
    }
    setTpToDelete(tp);
  };

  const handleConfirmDeleteTp = async () => {
    if (!tpToDelete) return;
    try {
      await deleteDoc(getTpRef(tpToDelete.id));
      const relatedNilai = state.nilaiIntrakurikuler.filter(n => n.idTp === tpToDelete.id);
      for (const item of relatedNilai) {
        await deleteDoc(getNilaiIntraRef(item.idSiswa, tpToDelete.id));
      }
      showToast("Berhasil menghapus Tujuan Pembelajaran (TP)!", "success");
      setTpToDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tujuanPembelajaran/${tpToDelete.id}`);
    }
  };

  // --- ACTIONS: KOKURI ---
  const handleAddSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subForm.namaSubdimensi || !subForm.idKelas) return;

    if (!isAdmin) {
      showToast("Akses Ditolak: Hanya Admin yang dapat mengelola butir Subdimensi P5!", "error");
      return;
    }

    try {
      const id = editingSub ? editingSub.id : ("SD-" + Date.now());
      const newSub: SubdimensiKokurikuler = {
        id,
        namaSubdimensi: subForm.namaSubdimensi,
        idKelas: subForm.idKelas,
        descBerkembang: subForm.descBerkembang || "",
        descCakap: subForm.descCakap || "",
        descMahir: subForm.descMahir || "",
        capaian: subForm.capaian || {}
      };
      await setDoc(getSubdimensiRef(id), sanitizeForFirestore(newSub));
      setSubForm({ namaSubdimensi: "", idKelas: subForm.idKelas, descBerkembang: "", descCakap: "", descMahir: "", capaian: {} });
      setEditingSub(null);
      setShowAddSub(false);
      showToast(editingSub ? "Subdimensi berhasil diperbarui" : "Subdimensi berhasil ditambahkan");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "subdimensiKokurikuler");
    }
  };

  const handleSaveLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!labelForm.namaLabel) return;

    if (!isAdmin) {
      showToast("Gagal: Hanya Admin yang dapat mengelola label", "error");
      return;
    }

    try {
      const id = editingLabel ? editingLabel.id : ("L-" + Date.now());
      const newLabel: LabelP5 = {
        id,
        namaLabel: labelForm.namaLabel,
        order: Number(labelForm.order) || (state.labelP5.length + 1)
      };
      await setDoc(doc(db, "labelP5", id), newLabel);
      setLabelForm({ namaLabel: "", order: 0 });
      setEditingLabel(null);
      showToast(editingLabel ? "Label berhasil diperbarui" : "Label berhasil ditambahkan");
    } catch (err) {
      console.error("Error saving label:", err);
      handleFirestoreError(err, OperationType.WRITE, "labelP5");
    }
  };

  const handleDeleteLabel = async (label: LabelP5) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, "labelP5", label.id));
      showToast("Label berhasil dihapus");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, "labelP5");
    }
  };

  // --- ACTIONS: SAVE GRADES ---
  const handleSetGradeIntra = async (idSiswa: string, idTp: string, val: string) => {
    if (!canAccessSiswa(idSiswa)) {
      showToast("Akses Ditolak: Siswa ini bukan berada di kelas Anda!", "error");
      return;
    }
    try {
      const docRef = getNilaiIntraRef(idSiswa, idTp);
      if (val === "") {
        // If we clear the grade, we might still want to keep the description, 
        // but usually, clearing grade means clearing the assessment. 
        // For safety, let's just clear the "nilai" field but keep the document if deskripsi exists.
        const snap = await getDoc(docRef);
        if (snap.exists() && snap.data().deskripsi) {
          await updateDoc(docRef, { nilai: "" });
        } else {
          await deleteDoc(docRef);
        }
      } else {
        await setDoc(docRef, { idSiswa, idTp, nilai: val }, { merge: true });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "nilaiIntrakurikuler");
    }
  };

  const handleUpdateDescriptionIntra = async (idSiswa: string, idTp: string, text: string) => {
    if (!canAccessSiswa(idSiswa)) {
      showToast("Akses Ditolak: Siswa ini bukan berada di kelas Anda!", "error");
      return;
    }
    try {
      const docRef = getNilaiIntraRef(idSiswa, idTp);
      await setDoc(docRef, { idSiswa, idTp, deskripsi: text }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "nilaiIntrakurikuler/deskripsi");
    }
  };

  const handleSetGradeKokuri = async (idSiswa: string, idSubdimensi: string, val: string) => {
    if (!canAccessSiswa(idSiswa)) {
      showToast("Akses Ditolak: Siswa ini bukan berada di kelas Anda!", "error");
      return;
    }
    try {
      const docRef = getNilaiKokuriRef(idSiswa, idSubdimensi);
      if (val === "") {
        const snap = await getDoc(docRef);
        if (snap.exists() && snap.data().deskripsi) {
          await updateDoc(docRef, { nilai: "" });
        } else {
          await deleteDoc(docRef);
        }
      } else {
        await setDoc(docRef, { idSiswa, idSubdimensi, nilai: val }, { merge: true });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "nilaiKokurikuler");
    }
  };

  const handleUpdateDescriptionKokuri = async (idSiswa: string, idSubdimensi: string, text: string) => {
    if (!canAccessSiswa(idSiswa)) {
      showToast("Akses Ditolak: Siswa ini bukan berada di kelas Anda!", "error");
      return;
    }
    try {
      const docRef = getNilaiKokuriRef(idSiswa, idSubdimensi);
      await setDoc(docRef, { idSiswa, idSubdimensi, deskripsi: text }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "nilaiKokurikuler/deskripsi");
    }
  };

  // --- ACTIONS: SCHOOL & SETTINGS ---
  const handleUpdateSchool = async (field: keyof DataSekolah, val: any) => {
    if (!isAdmin) {
      showToast("Akses Ditolak: Hanya Admin yang dapat mengubah identitas data sekolah!", "error");
      return;
    }

    try {
      const schoolRef = doc(db, "dataSekolah", "default");
      
      // Prevent Firestore 1MB limits by rejecting values that exceed safe margins
      if ((field === "logo" || field === "logoSidebar" || field === "logoLogin") && typeof val === "string" && val.length > 600000) {
        showToast("Ukuran file logo terlalu besar. Silakan upload ulang file gambar yang lebih kecil (di bawah 500 KB).", "error");
        return;
      }

      let logoToSave = state.dataSekolah.logo || "";
      if (logoToSave.length > 600000) {
        console.warn("Melindungi Firestore: Logo lama terlalu besar, dikosongkan pengaman.");
        logoToSave = "";
      }

      await setDoc(schoolRef, sanitizeForFirestore({ 
        ...state.dataSekolah, 
        logo: field === "logo" ? val : logoToSave,
        [field]: val 
      }));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "dataSekolah/default");
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>, field: "logo" | "logoSidebar" | "logoLogin" = "logo") => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64Str = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxW = 150;
        const maxH = 150;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxW) {
            height = Math.round((height * maxW) / width);
            width = maxW;
          }
        } else {
          if (height > maxH) {
            width = Math.round((width * maxH) / height);
            height = maxH;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          
          const isPng = file.type === "image/png";
          const format = isPng ? "image/png" : "image/jpeg";
          const quality = isPng ? undefined : 0.75;
          const compressed = canvas.toDataURL(format, quality);
          handleUpdateSchool(field, compressed);
        } else {
          handleUpdateSchool(field, base64Str);
        }
      };
      img.onerror = () => {
        handleUpdateSchool(field, base64Str);
      };
      img.src = base64Str;
    };
    reader.readAsDataURL(file);
    if (e.target) e.target.value = "";
  };

  // --- ACTIONS: NOTES & AI ASSIST ---
  const handleSaveCatatan = async (idSiswa: string, text: string) => {
    if (!canAccessSiswa(idSiswa)) {
      showToast("Akses Ditolak: Siswa ini bukan berada di kelas Anda!", "error");
      return;
    }
    try {
      await setDoc(getCatatanRef(idSiswa), { idSiswa, catatan: text });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "catatanAnak");
    }
  };

  const composeAiItemText = async (idSiswa: string, idItem: string, type: "intra" | "kokuri") => {
    if (!canAccessSiswa(idSiswa)) {
      showToast("Akses Ditolak: Siswa ini bukan berada di kelas Anda!", "error");
      return;
    }
    const siswaItem = visibleSiswa.find(s => s.id === idSiswa);
    if (!siswaItem) return;

    let promptText = "";

    if (type === "intra") {
      const kat = state.kategoriIntrakurikuler.find(k => k.id === idItem);
      const catName = kat?.namaKategori || "";
      const catTps = state.tujuanPembelajaran.filter(tp => tp.idKelas === siswaItem.idKelas && tp.idKategori === idItem);
      const tpSummary = catTps.map((tp, idx) => {
        const score = state.nilaiIntrakurikuler.find(n => n.idSiswa === idSiswa && n.idTp === tp.id)?.nilai || "Berkembang";
        return `${idx + 1}. Tujuan Pembelajaran: "${tp.deskripsi}" (Capaian: ${score})`;
      }).join("\n");

      const firstName = (siswaItem.namaSiswa || "Ananda").split(" ")[0];
      promptText = `Buatkan deskripsi/narasi perkembangan gabungan (paling banyak 2-3 kalimat) yang meresumekan (merekapitulasi) capaian belajar untuk kategori kompetensi "${catName}" bagi siswa bernama ${siswaItem.namaSiswa}. 
Berikut adalah rincian capaian setiap Tujuan Pembelajaran (TP) di kategori ini:
${tpSummary}

Tuliskan ulasan dalam bahasa Indonesia yang hangat, bersahabat, profesional, positif, dan santun. Fokus pada kelebihan, progres, dan apresiasi apa yang sudah dicapai anak, dengan menggunakan kata ganti 'ananda ${firstName}' atau '${firstName}'.`;
    } else {
      const sub = state.subdimensiKokurikuler.find(s => s.id === idItem);
      const itemDesc = sub?.namaSubdimensi || "";
      const itemScore = state.nilaiKokurikuler.find(n => n.idSiswa === idSiswa && n.idSubdimensi === idItem)?.nilai || "Berkembang";
      promptText = `Buatkan deskripsi ringkas, positif, dan santun (1-2 kalimat) untuk capaian "${itemDesc}" dengan predikat "${itemScore}" untuk siswa bernama ${siswaItem.namaSiswa}. Fokus pada apa yang sudah dicapai anak dengan bahasa yang hangat.`;
    }

    setGeneratingAiItem(idItem);
    try {
      const response = await fetch("/api/gemini/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptText,
          context: {
            namaSiswa: siswaItem.namaSiswa,
            namaKelas: state.kelas.find(k => k.id === siswaItem.idKelas)?.namaKelas || "PAUD",
            intrakurikuler: [], // Minimal context as we use manual prompt
            kokurikuler: []
          },
          useGroq: state.dataSekolah.useGroq,
          groqApiKey: state.dataSekolah.groqApiKey,
          groqModel: state.dataSekolah.groqModel
        })
      });

      const data = await response.json();
      if (response.ok && data.text) {
        if (type === "intra") {
          handleUpdateDescriptionIntra(idSiswa, idItem, data.text);
        } else {
          handleUpdateDescriptionKokuri(idSiswa, idItem, data.text);
        }
        showToast("Narasi berhasil dibuat oleh AI!", "success");
      } else {
        showToast("Gagal memproses AI: " + (data.error || "Umpan balik tidak ditemukan."), "error");
      }
    } catch (e: any) {
      console.error(e);
      showToast("Error memproses AI: " + (e?.message || e), "error");
    } finally {
      setGeneratingAiItem(null);
    }
  };

  const composeAiText = async (idSiswa: string) => {
    if (!canAccessSiswa(idSiswa)) {
      showToast("Akses Ditolak: Siswa ini bukan berada di kelas Anda!", "error");
      return;
    }
    const siswaItem = visibleSiswa.find(s => s.id === idSiswa);
    if (!siswaItem) return;

    setGeneratingAi(idSiswa);
    try {
      const classItem = state.kelas.find(k => k.id === siswaItem.idKelas);
      const studentIntras = state.kategoriIntrakurikuler.map(kat => {
        const catDescDoc = state.nilaiIntrakurikuler.find(nn => nn.idSiswa === idSiswa && nn.idTp === kat.id);
        const catDesc = catDescDoc?.deskripsi ? ` - Catatan Capaian: ${catDescDoc.deskripsi}` : "";
        const childTps = state.tujuanPembelajaran
          .filter(tp => tp.idKelas === siswaItem.idKelas && tp.idKategori === kat.id)
          .map(tp => {
            const n = state.nilaiIntrakurikuler.find(nn => nn.idSiswa === idSiswa && nn.idTp === tp.id);
            return `${tp.deskripsi} (${n?.nilai || "Belum dinilai"})`;
          }).join(", ");
        return `Kategori ${kat.namaKategori}: [${childTps}].${catDesc}`;
      });

      const studentKokuris = state.subdimensiKokurikuler
        .filter(sub => sub.idKelas === siswaItem.idKelas)
        .map(sub => {
          const n = state.nilaiKokurikuler.find(nn => nn.idSiswa === idSiswa && nn.idSubdimensi === sub.id);
          const score = n?.nilai || "Belum dinilai";
          const desc = n?.deskripsi ? ` - Aktivitas projek: ${n.deskripsi}` : "";
          return `${sub.namaSubdimensi} (${score})${desc}`;
        });

      const response = await fetch("/api/gemini/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: aiPromptCustom,
          context: {
            namaSiswa: siswaItem.namaSiswa,
            namaKelas: classItem?.namaKelas || "PAUD",
            intrakurikuler: studentIntras,
            kokurikuler: studentKokuris
          },
          useGroq: state.dataSekolah.useGroq,
          groqApiKey: state.dataSekolah.groqApiKey,
          groqModel: state.dataSekolah.groqModel
        })
      });

      const data = await response.json();
      if (response.ok && data.text) {
        handleSaveCatatan(idSiswa, data.text);
        setAiPromptCustom("");
        showToast("Narasi raport berhasil disusun oleh AI!", "success");
      } else {
        showToast("Gagal memproses narasi AI: " + (data.error || "Umpan balik tidak ditemukan."), "error");
      }
    } catch (e: any) {
      console.error(e);
      showToast("Error memproses AI. Silakan periksa koneksi Anda.", "error");
    } finally {
      setGeneratingAi(null);
    }
  };

  // --- ACTIONS: ATTENDANCE ---
  const handleUpdateKehadiran = async (idSiswa: string, field: "sakit" | "ijin" | "tanpaKet", val: number) => {
    if (!canAccessSiswa(idSiswa)) {
      showToast("Akses Ditolak: Siswa ini bukan berada di kelas Anda!", "error");
      return;
    }
    try {
      const current = state.kehadiran.find(k => k.idSiswa === idSiswa) || { sakit: 0, ijin: 0, tanpaKet: 0 };
      const nextVal = {
        idSiswa,
        sakit: field === "sakit" ? Math.max(0, val) : current.sakit,
        ijin: field === "ijin" ? Math.max(0, val) : current.ijin,
        tanpaKet: field === "tanpaKet" ? Math.max(0, val) : current.tanpaKet,
      };
      await setDoc(getKehadiranRef(idSiswa), nextVal);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "kehadiran");
    }
  };

  // --- ACTIONS: EXPORT & IMPORT ---
  const handleExportData = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Backup-Data-Raport-PAUD-${(state.dataSekolah.namaSekolah || "Sekolah").replace(/\s+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportData = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isAdmin) {
      showToast("Akses Ditolak: Hanya Admin yang dapat mengimpor data!", "error");
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.kelas && parsed.siswa && parsed.dataSekolah) {
          setDbLoading(true);
          await setDoc(doc(db, "dataSekolah", "default"), sanitizeForFirestore(parsed.dataSekolah));
          
          for (const k of parsed.kelas) {
            await setDoc(getKelasRef(k.id), sanitizeForFirestore(k));
          }
          for (const s of parsed.siswa) {
            await setDoc(getSiswaRef(s.id), sanitizeForFirestore(s));
          }
          if (parsed.tujuanPembelajaran) {
            for (const tp of parsed.tujuanPembelajaran) {
              await setDoc(getTpRef(tp.id), sanitizeForFirestore(tp));
            }
          }
          if (parsed.subdimensiKokurikuler) {
            for (const sub of parsed.subdimensiKokurikuler) {
              await setDoc(getSubdimensiRef(sub.id), sanitizeForFirestore(sub));
            }
          }
          if (parsed.nilaiIntrakurikuler) {
            for (const ni of parsed.nilaiIntrakurikuler) {
              await setDoc(getNilaiIntraRef(ni.idSiswa, ni.idTp), sanitizeForFirestore(ni));
            }
          }
          if (parsed.nilaiKokurikuler) {
            for (const nk of parsed.nilaiKokurikuler) {
              await setDoc(getNilaiKokuriRef(nk.idSiswa, nk.idSubdimensi), sanitizeForFirestore(nk));
            }
          }
          if (parsed.catatanAnak) {
            for (const c of parsed.catatanAnak) {
              await setDoc(getCatatanRef(c.idSiswa), sanitizeForFirestore(c));
            }
          }
          if (parsed.kehadiran) {
            for (const kh of parsed.kehadiran) {
              await setDoc(getKehadiranRef(kh.idSiswa), sanitizeForFirestore(kh));
            }
          }
          showToast("Data sekolah berhasil dipulihkan (Import sukses)!", "success");
        } else {
          showToast("Format file tidak valid.", "error");
        }
      } catch (err) {
        showToast("Gagal membaca file JSON.", "error");
      } finally {
        setDbLoading(false);
      }
    };
    reader.readAsText(file);
  };

  const handleImportPreviousData = async (type: 'siswa' | 'intra' | 'kokuri', sourceYear: string) => {
    const cleanSource = sourceYear.trim();
    if (!cleanSource) {
      showToast("Silakan masukkan Tahun Pelajaran Asal terlebih dahulu (contoh: 2024/2025).", "error");
      return;
    }
    
    if (!isAdmin) {
      showToast("Akses Ditolak: Hanya Admin yang dapat mengambil data.", "error");
      return;
    }

    const normSource = cleanSource.replace(/\//g, "_").replace(/\s+/g, "_");
    const normDest = getNormYear();

    if (normSource === normDest) {
      showToast("Tahun Pelajaran asal dan tujuan tidak boleh sama!", "error");
      return;
    }

    try {
      setImportingPrevData(true);

      if (type === 'siswa') {
        const kelasColRef = collection(db, "tahun_pelajaran", normSource, "kelas");
        const kelasSnap = await getDocs(kelasColRef);
        
        let copiedKelasCount = 0;
        for (const d of kelasSnap.docs) {
          const item = sanitizeForFirestore(d.data());
          await setDoc(getKelasRef(d.id), item);
          copiedKelasCount++;
        }

        const siswaColRef = collection(db, "tahun_pelajaran", normSource, "siswa");
        const siswaSnap = await getDocs(siswaColRef);
        
        let copiedSiswaCount = 0;
        for (const d of siswaSnap.docs) {
          const item = sanitizeForFirestore(d.data());
          await setDoc(getSiswaRef(d.id), item);
          copiedSiswaCount++;
        }

        if (copiedKelasCount === 0 && copiedSiswaCount === 0) {
          showToast(`Tidak ditemukan data kelas/siswa pada Tahun Pelajaran "${cleanSource}". Periksa penulisan tahun asal.`, "info");
        } else {
          showToast(`Berhasil mengambil ${copiedKelasCount} Kelas dan ${copiedSiswaCount} Siswa lama dari Tahun Pelajaran ${cleanSource}!`, "success");
        }
      } 
      else if (type === 'intra') {
        const tpColRef = collection(db, "tahun_pelajaran", normSource, "tujuanPembelajaran");
        const tpSnap = await getDocs(tpColRef);

        let copiedTpCount = 0;
        for (const d of tpSnap.docs) {
          const item = sanitizeForFirestore(d.data());
          await setDoc(getTpRef(d.id), item);
          copiedTpCount++;
        }

        if (copiedTpCount === 0) {
          showToast(`Tidak ditemukan data Intrakurikuler (TP) pada Tahun Pelajaran "${cleanSource}".`, "info");
        } else {
          showToast(`Berhasil mengambil ${copiedTpCount} Tujuan Pembelajaran lama dari Tahun Pelajaran ${cleanSource}!`, "success");
        }
      } 
      else if (type === 'kokuri') {
        const subColRef = collection(db, "tahun_pelajaran", normSource, "subdimensiKokurikuler");
        const subSnap = await getDocs(subColRef);

        let copiedSubCount = 0;
        for (const d of subSnap.docs) {
          const item = sanitizeForFirestore(d.data());
          await setDoc(getSubdimensiRef(d.id), item);
          copiedSubCount++;
        }

        if (copiedSubCount === 0) {
          showToast(`Tidak ditemukan data Kokurikuler pada Tahun Pelajaran "${cleanSource}".`, "info");
        } else {
          showToast(`Berhasil mengambil ${copiedSubCount} Subdimensi Kokurikuler lama dari Tahun Pelajaran ${cleanSource}!`, "success");
        }
      }
    } catch (err: any) {
      console.error("Error importing previous data:", err);
      showToast(`Gagal mengambil data: ${err?.message || String(err)}`, "error");
    } finally {
      setImportingPrevData(false);
    }
  };

  // --- FILTERED COMPUTATIONS ---
  const filteredSiswa = visibleSiswa.filter(s => {
    if (!isAdmin && (!s.idKelas || !visibleKelasIds.has(s.idKelas))) return false;
    const matchClass = selectedKelasFilter ? s.idKelas === selectedKelasFilter : true;
    const q = searchSiswa.toLowerCase();
    const matchSearch = (s.namaSiswa || "").toLowerCase().includes(q) || 
                        (s.nisn || "").includes(searchSiswa) || 
                        (s.namaAyah || "").toLowerCase().includes(q);
    return matchClass && matchSearch;
  });

  const getSiswaClassLabel = (idKelas?: string) => {
    if (!idKelas) return "Belum Masuk Kelas";
    const found = visibleKelas.find(k => k.id === idKelas);
    return found ? found.namaKelas : "Kelas Tidak valid";
  };

  // Report Card Prep
  const printSiswa = visibleSiswa.find(s => s.id === printSiswaId);
  const printKelasItem = visibleKelas.find(k => k.id === printSiswa?.idKelas);
  const printCatatanSiswa = state.catatanAnak.find(c => c.idSiswa === printSiswaId)?.catatan || "Ananda aktif bersosialisasi dan mengikuti instruksi dengan baik.";
  const printAbsensi = state.kehadiran.find(k => k.idSiswa === printSiswaId) || { sakit: 0, ijin: 0, tanpaKet: 0 };

  if (!currentUser) {
    return (
      <div className="relative flex flex-col items-end justify-center min-h-screen p-6 md:pr-16 overflow-hidden bg-slate-900">
        {/* Background 3D Realistik Image with Overlay */}
        <div className="absolute inset-0 z-0">
          <img 
            src={loginBgBase64} 
            alt="PAUD Kusuma Mijen Demak Gate" 
            className="w-full h-full object-cover object-center filter brightness-100 contrast-105 animate-fade-in"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/70 via-slate-950/25 to-transparent"></div>
        </div>

        <div className="relative z-10 w-full max-w-md bg-white/95 backdrop-blur-md rounded-3xl border border-white/20 shadow-2xl overflow-hidden p-8 space-y-6 animate-fade-in">
          {state.dataSekolah?.logoLogin && (
            <div className="flex justify-center -mb-2">
              <img src={state.dataSekolah.logoLogin} alt="Logo Login" className="max-h-20 max-w-[200px] object-contain" />
            </div>
          )}
          <div className="text-center space-y-2">
            <h1 className="text-2xl font-bold text-slate-900 font-display">PAUD KUSUMA MIJEN</h1>
            <p className="text-xs font-semibold text-emerald-700 tracking-wider uppercase">Gerbang Berangkat Sekolah &bull; Kurikulum Merdeka</p>
          </div>

          <div className="pt-2">
            {loginError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2 mb-4">
                <ShieldAlert className="w-4 h-4 flex-shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleUsernameLogin} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 uppercase">Nama Pengguna (Username)</label>
                <input
                  type="text"
                  required
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="Contoh: admin atau nama_guru"
                  className="w-full text-sm p-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white shadow-inner"
                  disabled={loginLoading}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 uppercase">Kata Sandi (Password)</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Masukkan kata sandi Anda"
                  className="w-full text-sm p-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white shadow-inner"
                  disabled={loginLoading}
                />
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
              >
                {loginLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Memvalidasi...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" /> Masuk ke Sistem Raport
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  if (dbLoading) {
    const loaderLogo = state.dataSekolah?.logo || state.dataSekolah?.logoLogin || state.dataSekolah?.logoSidebar;
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="text-center space-y-4">
          {loaderLogo ? (
            <div className="flex justify-center mb-1">
              <img src={loaderLogo} alt="Logo Loading" className="w-20 h-20 object-contain rounded-xl p-1 bg-white shadow-md border border-slate-100 animate-bounce" />
            </div>
          ) : (
            <div className="w-12 h-12 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          )}
          {loaderLogo && (
            <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          )}
          <div>
            <p className="text-slate-850 font-bold font-display">{state.dataSekolah?.namaSekolah || "Menghubungkan ke Cloud Firestore..."}</p>
            <p className="text-xs text-neutral-400 font-medium">Sinkronisasi data raport real-time sedang berjalan.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 md:flex-row antialiased relative">
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page {
            size: A4;
            margin: 2cm !important;
          }
          body {
            font-family: Arial, sans-serif !important;
          }
          .print-arial-large {
            font-family: Arial, "Helvetica Neue", Helvetica, sans-serif !important;
          }
          .print-arial-large table {
            font-size: 11pt !important;
            font-family: Arial, sans-serif !important;
          }
          .print-arial-large th, .print-arial-large td {
            font-size: 10.5pt !important;
            padding-top: 5px !important;
            padding-bottom: 5px !important;
            font-family: Arial, sans-serif !important;
          }
          .print-arial-large p, .print-arial-large italic {
            font-size: 12pt !important;
            font-family: Arial, sans-serif !important;
          }
          .print-arial-large h3, .print-arial-large h4 {
            font-size: 13.5pt !important;
            font-family: Arial, sans-serif !important;
          }
        }
      `}} />
      
      {/* MOBILE BACKDROP DRAWER EFFECT */}
      {isSidebarOpenOnMobile && (
        <div 
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 md:hidden" 
          onClick={() => setIsSidebarOpenOnMobile(false)}
        />
      )}

      {/* SIDEBAR NAVIGATION - Hidden during printing */}
      <aside className={`fixed md:sticky md:top-0 md:h-screen w-64 bg-[#086B00] text-white flex-shrink-0 flex flex-col no-print z-50 md:z-10 border-r border-[#065000] shadow-md transition-transform duration-300 ${
        isSidebarOpenOnMobile ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      }`}>
        <div className="p-5 border-b border-white/10 bg-black/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white border border-white/20 font-bold shadow-md overflow-hidden">
              {state.dataSekolah?.logoSidebar ? (
                <img src={state.dataSekolah.logoSidebar} alt="Logo" className="w-full h-full object-cover" />
              ) : (
                "📝"
              )}
            </div>
            <div>
              <h1 className="font-bold tracking-tight leading-tight text-white font-display text-base">E - Raport PAUD</h1>
              <p className="text-[10px] text-green-100/80 font-semibold uppercase tracking-wider">Pendidikan Anak Usia Dini</p>
            </div>
          </div>
          <button
            onClick={() => setIsSidebarOpenOnMobile(false)}
            className="md:hidden p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
            title="Tutup menu"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="px-5 py-2.5 mt-3 text-[11px] bg-white/10 mx-4 rounded-xl text-white border border-white/5">
          <span className="font-bold block truncate mb-0.5">{state.dataSekolah.namaSekolah || "Nama Sekolah"}</span>
          <div className="opacity-80 font-semibold text-[10px]">Tahun Pelajaran {state.dataSekolah.thAjaran}</div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
          <button
            onClick={() => { setActiveTab("dashboard"); setIsSidebarOpenOnMobile(false); }}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition-all ${
              activeTab === "dashboard" ? "bg-white/20 text-white shadow-md font-bold" : "text-white/80 hover:bg-white/10 hover:text-white font-semibold"
            }`}
          >
            <Home className="w-4 h-4" /> Dashboard
          </button>

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setIsMasterDataExpanded(!isMasterDataExpanded)}
              className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-white/5 transition-all text-left cursor-pointer font-sans ${
                isMasterDataExpanded ? "text-white" : "text-white/60"
              }`}
            >
              <span>Master Data</span>
              <ChevronDown className={`w-3.5 h-3.5 text-white/50 transition-transform duration-200 ${isMasterDataExpanded ? "rotate-180" : ""}`} />
            </button>
            
            {isMasterDataExpanded && (
              <div className="pl-2 space-y-1.5 border-l-2 border-white/10 ml-4 animate-fadeIn">
                {currentUserProfile?.role === 'admin' && (
                  <button
                    onClick={() => { setActiveTab("kelas"); setIsSidebarOpenOnMobile(false); }}
                    className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm transition-all cursor-pointer ${
                      activeTab === "kelas" ? "bg-white/20 text-white font-bold shadow-md" : "text-white/70 hover:bg-white/5 hover:text-white font-semibold"
                    }`}
                  >
                    <Home className="w-4 h-4 rotate-45" /> Data Kelas
                  </button>
                )}
                
                <button
                  onClick={() => { setActiveTab("siswa"); setIsSidebarOpenOnMobile(false); }}
                  className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm transition-all cursor-pointer ${
                    activeTab === "siswa" ? "bg-white/20 text-white font-bold shadow-md" : "text-white/70 hover:bg-white/5 hover:text-white font-semibold"
                  }`}
                >
                  <Users className="w-4 h-4" /> Data Siswa
                </button>

                {currentUserProfile?.role === 'admin' && (
                  <>
                    <button
                      onClick={() => { setActiveTab("intra"); setIsSidebarOpenOnMobile(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm transition-all cursor-pointer ${
                        activeTab === "intra" ? "bg-white/20 text-white font-bold shadow-md" : "text-white/70 hover:bg-white/5 hover:text-white font-semibold"
                      }`}
                    >
                      <BookOpen className="w-4 h-4" /> Intrakurikuler
                    </button>

                    <button
                      onClick={() => { setActiveTab("kokuri"); setIsSidebarOpenOnMobile(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm transition-all cursor-pointer ${
                        activeTab === "kokuri" ? "bg-white/20 text-white font-bold shadow-md" : "text-white/70 hover:bg-white/5 hover:text-white font-semibold"
                      }`}
                    >
                      <Award className="w-4 h-4" /> Kokurikuler
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setIsPenilaianExpanded(!isPenilaianExpanded)}
              className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-white/5 transition-all text-left cursor-pointer font-sans ${
                isPenilaianExpanded ? "text-white" : "text-white/60"
              }`}
            >
              <span>Penilaian</span>
              <ChevronDown className={`w-3.5 h-3.5 text-white/50 transition-transform duration-200 ${isPenilaianExpanded ? "rotate-180" : ""}`} />
            </button>

            {isPenilaianExpanded && (
              <div className="pl-2 space-y-1.5 border-l-2 border-white/10 ml-4 animate-fadeIn">
            <button
              onClick={() => { setActiveTab("nilai"); setNilaiSubTab("intra"); setIsSidebarOpenOnMobile(false); }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === "nilai" && nilaiSubTab === "intra" ? "bg-white/20 text-white shadow-md font-bold" : "text-white/70 hover:bg-white/5 hover:text-white font-semibold"
              }`}
            >
              <BookOpen className="w-4 h-4" /> Nilai Intrakurikuler
            </button>
            <button
              onClick={() => { setActiveTab("nilai"); setNilaiSubTab("kokuri"); setIsSidebarOpenOnMobile(false); }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === "nilai" && nilaiSubTab === "kokuri" ? "bg-white/20 text-white shadow-md font-bold" : "text-white/70 hover:bg-white/5 hover:text-white font-semibold"
              }`}
            >
              <Award className="w-4 h-4" /> Nilai Kokurikuler
            </button>
            <button
              onClick={() => { setActiveTab("nilai"); setNilaiSubTab("catatan"); setIsSidebarOpenOnMobile(false); }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === "nilai" && nilaiSubTab === "catatan" ? "bg-white/20 text-white shadow-md font-bold" : "text-white/70 hover:bg-white/5 hover:text-white font-semibold"
              }`}
            >
              <Sparkles className="w-4 h-4" /> Catatan Siswa (AI)
            </button>
            <button
              onClick={() => { setActiveTab("nilai"); setNilaiSubTab("kehadiran"); setIsSidebarOpenOnMobile(false); }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === "nilai" && nilaiSubTab === "kehadiran" ? "bg-white/20 text-white shadow-md font-bold" : "text-white/70 hover:bg-white/5 hover:text-white font-semibold"
              }`}
            >
              <UserCheck className="w-4 h-4" /> Kehadiran
            </button>
              </div>
            )}
          </div>

          {/* CORE FLAT MENUS FOR MAIN ACTIONS */}
          {currentUserProfile?.role === 'admin' && (
            <>
              <button
                onClick={() => { 
                  setActiveTab("cetak"); 
                  setIsSidebarOpenOnMobile(false);
                  if (visibleSiswa.length > 0 && !printSiswaId) {
                    setPrintSiswaId(visibleSiswa[0].id);
                  }
                }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                  activeTab === "cetak" ? "bg-white/20 text-white shadow-md font-bold" : "text-white/70 hover:bg-white/5 hover:text-white font-semibold"
                }`}
              >
                <Printer className="w-4 h-4" /> Cetak Raport PAUD
              </button>

              <button
                onClick={() => { setActiveTab("pengaturan"); setIsSidebarOpenOnMobile(false); }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                  activeTab === "pengaturan" ? "bg-white/20 text-white shadow-md font-bold" : "text-white/70 hover:bg-white/5 hover:text-white font-semibold"
                }`}
              >
                <Settings className="w-4 h-4" /> Pengaturan Sekolah
              </button>
            </>
          )}
        </nav>

        {/* ACTIVE USER PROFILE & SIGN OUT */}
        <div className="p-4 mx-4 mb-4 bg-white/10 rounded-2xl text-xs text-white/90 font-medium border border-white/10 flex-shrink-0">
          <div className="text-white/60 text-[10px] font-black uppercase mb-1 tracking-widest">Pengguna Masuk</div>
          <div className="text-white text-xs font-bold truncate leading-tight uppercase">{currentUserProfile?.nama || currentUser?.displayName}</div>
          <div className="opacity-80 text-[11px] font-mono mt-1 text-white/70">
            Peran: <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-black ${
              currentUserProfile?.role === "admin" ? "bg-white text-[#086B00]" : "bg-white text-teal-800"
            }`}>{currentUserProfile?.role?.toUpperCase()}</span>
          </div>
          <button
            onClick={async () => {
              try {
                await signOut(auth);
                setKelasLoaded(false);
                setSelectedKelasFilter("");
                setSelectedKelasFilterIntra("");
                setSelectedKelasFilterKokuri("");
                setSelectedKelasFilterKehadiran("");
                setSelectedSiswaIdIntra("");
                setSelectedSiswaIdKokuri("");
                setSelectedSiswaIdCatatan("");
                setPrintKelasId("");
                setPrintSiswaId("");
                setSearchSiswa("");
                setIsSidebarOpenOnMobile(false);
              } catch (signOutErr) {
                console.error("Gagal keluar:", signOutErr);
              }
            }}
            className="w-full mt-3 py-2 bg-white/10 hover:bg-white/20 text-white font-black rounded-xl text-[10px] uppercase tracking-widest transition flex items-center justify-center gap-2 border border-white/10"
          >
            <LogOut className="w-3.5 h-3.5" /> Keluar Sesi
          </button>
        </div>
      </aside>

      {/* CORE WORKSPACE */}
      <main className="flex-1 flex flex-col min-w-0 print:p-0 print:bg-white">
        
        {/* TOP BAR - Hidden during printing */}
        <header className="bg-white border-b border-neutral-200/80 h-16 flex items-center justify-between px-4 md:px-6 no-print flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarOpenOnMobile(true)}
              className="md:hidden p-2 -ml-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Buka menu"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-neutral-400 text-sm hidden sm:inline">Dashboard</span>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-400 hidden sm:inline" />
              <span className="text-neutral-700 font-medium capitalize text-sm">{activeTab.replace("-", " ")}</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs font-semibold text-neutral-700">{currentUserProfile?.nama || currentUser?.displayName}</div>
              <div className="text-[10px] text-neutral-400">{state.dataSekolah.namaSekolah || "TK Bunga Bangsa"}</div>
            </div>
          </div>
        </header>

        {/* WORKSPACE AREA CONTAINER */}
        <div className="flex-1 p-4 sm:p-6 overflow-visible print:p-0 print:overflow-visible">
          
          {/* TAB A: DASHBOARD */}
          {activeTab === "dashboard" && (
            <div className="space-y-6 animate-fade-in no-print font-sans">
              
              {/* DASHBOARD OVERVIEW CARD */}
              <div className="space-y-2">
                <h2 className="text-xl font-bold text-slate-800 font-display">Dashboard Overview</h2>
                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
                  <div className="flex items-center gap-4 flex-1">
                    <div className="w-14 h-14 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600 shadow-sm border border-emerald-100">
                      <Calendar className="w-7 h-7" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Tahun Pelajaran</div>
                      <div className="text-2xl font-black text-slate-800 font-display">{state.dataSekolah.thAjaran || "2025/2026"}</div>
                    </div>
                  </div>
                  
                  <div className="hidden md:block h-12 w-px bg-slate-100"></div>

                  <div className="flex items-center justify-end flex-1 text-right">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Semester</div>
                      <div className="text-2xl font-black text-slate-800 font-display">{state.dataSekolah.semester || "I (Ganjil)"}</div>
                    </div>
                  </div>
                </div>
              </div>


              {/* STATS COUNT */}
              {(() => {
                const activeKelasId = (selectedKelasFilter && visibleKelasIds.has(selectedKelasFilter))
                  ? selectedKelasFilter
                  : (visibleKelas[0]?.id || "");
                const classStudents = activeKelasId
                  ? visibleSiswa.filter(s => s.idKelas === activeKelasId)
                  : [];
                const totalStudents = classStudents.length;

                // Status computed helper functions
                const getIntraStatus = (studentId: string, idKelas: string) => {
                  const classTps = visibleTps.filter(tp => tp.idKelas === idKelas);
                  const classTpsCount = classTps.length;
                  if (classTpsCount === 0) return { label: "Belum Dinilai", code: "belum", evaluated: 0, total: 0 };
                  
                  const evaluatedCount = classTps.filter(tp => 
                    state.nilaiIntrakurikuler.some(n => n.idSiswa === studentId && n.idTp === tp.id && n.nilai)
                  ).length;

                  if (evaluatedCount === 0) {
                    return { label: "Belum Dinilai", code: "belum", evaluated: 0, total: classTpsCount };
                  } else if (evaluatedCount === classTpsCount) {
                    return { label: `Lengkap (${evaluatedCount}/${classTpsCount})`, code: "lengkap", evaluated: evaluatedCount, total: classTpsCount };
                  } else {
                    return { label: `Kurang (${evaluatedCount}/${classTpsCount})`, code: "kurang", evaluated: evaluatedCount, total: classTpsCount };
                  }
                };

                const getKokuriStatus = (studentId: string, idKelas: string) => {
                  const classSubs = visibleSubs.filter(sub => sub.idKelas === idKelas);
                  const classSubsCount = classSubs.length;
                  if (classSubsCount === 0) return { label: "Belum Dinilai", code: "belum", evaluated: 0, total: 0 };

                  const evaluatedCount = classSubs.filter(sub => 
                    state.nilaiKokurikuler.some(n => n.idSiswa === studentId && n.idSubdimensi === sub.id && n.nilai)
                  ).length;

                  if (evaluatedCount === 0) {
                    return { label: "Belum Dinilai", code: "belum", evaluated: 0, total: classSubsCount };
                  } else if (evaluatedCount === classSubsCount) {
                    return { label: `Lengkap (${evaluatedCount}/${classSubsCount})`, code: "lengkap", evaluated: evaluatedCount, total: classSubsCount };
                  } else {
                    return { label: `Kurang (${evaluatedCount}/${classSubsCount})`, code: "kurang", evaluated: evaluatedCount, total: classSubsCount };
                  }
                };

                const intraStats = classStudents.map(s => getIntraStatus(s.id, activeKelasId));
                const intraLengkap = intraStats.filter(st => st.code === "lengkap").length;
                const intraKurang = intraStats.filter(st => st.code === "kurang").length;
                const intraBelum = intraStats.filter(st => st.code === "belum").length;

                const kokuriStats = classStudents.map(s => getKokuriStatus(s.id, activeKelasId));
                const kokuriLengkap = kokuriStats.filter(st => st.code === "lengkap").length;
                const kokuriKurang = kokuriStats.filter(st => st.code === "kurang").length;
                const kokuriBelum = kokuriStats.filter(st => st.code === "belum").length;

                return (
                  <div className="space-y-6">
                    {!isAdmin && kelasLoaded && visibleKelas.length === 0 && (
                      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-amber-800 shadow-sm">
                        <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                        <div className="text-xs leading-relaxed">
                          <strong className="block text-sm text-amber-900 mb-0.5">Akun Guru Belum Ditautkan ke Kelas</strong>
                          Saat ini akun Anda belum ditautkan ke kelompok kelas mana pun. Silakan hubungi Admin Sekolah untuk menautkan akun Anda sebagai wali kelas di menu <strong>Data Kelas</strong> agar data siswa dan lembar penilaian kelas Anda muncul.
                        </div>
                      </div>
                    )}

                    {/* STATS BENTO ROW */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center gap-4 transition hover:shadow-md">
                        <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
                          <GraduationCap className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="text-neutral-400 text-[10px] font-bold uppercase tracking-wider">Total Siswa</div>
                          <div className="text-2xl font-black font-display text-slate-800 leading-none mt-1">{visibleSiswa.length}</div>
                        </div>
                      </div>
                      
                      <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center gap-4 transition hover:shadow-md">
                        <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                          <Home className="w-6 h-6 rotate-45" />
                        </div>
                        <div>
                          <div className="text-neutral-400 text-[10px] font-bold uppercase tracking-wider">Total Kelas</div>
                          <div className="text-2xl font-black font-display text-slate-800 leading-none mt-1">{visibleKelas.length}</div>
                        </div>
                      </div>

                      <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center gap-4 transition hover:shadow-md">
                        <div className="w-12 h-12 rounded-xl bg-orange-500/10 text-orange-600 flex items-center justify-center">
                          <BookOpen className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="text-neutral-400 text-[10px] font-bold uppercase tracking-wider">Total TP</div>
                          <div className="text-2xl font-black font-display text-slate-800 leading-none mt-1">{visibleTps.length}</div>
                        </div>
                      </div>

                      <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center gap-4 transition hover:shadow-md">
                        <div className="w-12 h-12 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
                          <Award className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="text-neutral-400 text-[10px] font-bold uppercase tracking-wider">Indikator Kokuri</div>
                          <div className="text-2xl font-black font-display text-slate-800 leading-none mt-1">{visibleSubs.length}</div>
                        </div>
                      </div>
                    </div>

                    {/* MONITORING HEADER SECTION */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mt-8 border-t border-slate-100 pt-6">
                      <div>
                        <h2 className="text-xl font-bold font-display text-slate-800 leading-tight">Monitoring Penilaian</h2>
                        <p className="text-xs text-neutral-400">Pantau kelengkapan nilai Intrakurikuler dan Kokurikuler siswa.</p>
                      </div>
                      {visibleKelas.length > 0 && (
                        isAdmin || visibleKelas.length > 1 ? (
                          <div className="relative">
                            <select
                              value={activeKelasId}
                              onChange={(e) => setSelectedKelasFilter(e.target.value)}
                              className="appearance-none font-sans font-medium text-xs text-slate-750 bg-white border border-slate-200 pl-8 pr-10 py-2 rounded-xl hover:bg-slate-50 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm"
                            >
                              {visibleKelas.map(k => (
                                <option key={k.id} value={k.id}>{k.namaKelas}</option>
                              ))}
                            </select>
                            <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                            <ChevronDown className="absolute right-2.5 top-2.5 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                          </div>
                        ) : (
                          <div className="text-xs bg-indigo-50 border border-indigo-150 px-3 py-2 rounded-xl text-indigo-700 font-semibold flex items-center gap-1.5 shadow-sm">
                            <GraduationCap className="w-3.5 h-3.5" />
                            Kelas Anda: {visibleKelas[0].namaKelas}
                          </div>
                        )
                      )}
                    </div>

                    {/* DONUT CHARTS PANEL */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* DONUT A: INTRAKURIKULER */}
                      <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-sm flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-2 mb-4">
                            <BookOpen className="w-4 h-4 text-orange-500" />
                            <h3 className="font-bold text-slate-800 text-sm tracking-tight font-display">Status Intrakurikuler (Kelas Terpilih)</h3>
                          </div>
                          
                          <div className="flex flex-col sm:flex-row items-center gap-4 py-2">
                            {/* Donut graphic */}
                            <div className="relative w-40 h-40 flex-shrink-0">
                              <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                  <Pie
                                    data={[
                                      { name: 'Lengkap', value: intraLengkap, color: '#10b981' },
                                      { name: 'Kurang', value: intraKurang, color: '#f59e0b' },
                                      { name: 'Belum Dinilai', value: intraBelum, color: '#ef4444' }
                                    ]}
                                    dataKey="value"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={48}
                                    outerRadius={68}
                                    paddingAngle={totalStudents > 0 ? 3 : 0}
                                  >
                                    {[
                                      { color: '#10b981' },
                                      { color: '#f59e0b' },
                                      { color: '#ef4444' }
                                    ].map((entry, idx) => (
                                      <Cell key={`cell-i-${idx}`} fill={entry.color} />
                                    ))}
                                  </Pie>
                                  <Tooltip formatter={(value) => [`${value} Siswa`]} />
                                </PieChart>
                              </ResponsiveContainer>
                              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-xl font-black text-slate-800 leading-none">{totalStudents}</span>
                                <span className="text-[9px] tracking-widest font-black text-slate-400 mt-1 uppercase">SISWA</span>
                              </div>
                            </div>

                            {/* Legend detail list */}
                            <div className="flex-1 space-y-2.5 w-full">
                              {[
                                { name: 'Lengkap', val: intraLengkap, color: 'bg-emerald-500' },
                                { name: 'Kurang', val: intraKurang, color: 'bg-amber-500' },
                                { name: 'Belum Dinilai', val: intraBelum, color: 'bg-red-500' }
                              ].map((item, idx) => {
                                const pct = totalStudents > 0 ? Math.round((item.val / totalStudents) * 100) : 0;
                                return (
                                  <div key={`leg-i-${idx}`} className="flex justify-between items-center text-xs text-slate-600 font-medium">
                                    <div className="flex items-center gap-2">
                                      <span className={`w-3 h-3 rounded-full ${item.color} flex-shrink-0`} />
                                      <span>{item.name}</span>
                                    </div>
                                    <span className="font-black text-slate-800">
                                      {item.val} <span className="text-neutral-400 font-normal font-mono">({pct}%)</span>
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* DONUT B: KOKURIKULER */}
                      <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-sm flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-2 mb-4">
                            <Award className="w-4 h-4 text-purple-500" />
                            <h3 className="font-bold text-slate-800 text-sm tracking-tight font-display">Status Kokurikuler (Kelas Terpilih)</h3>
                          </div>
                          
                          <div className="flex flex-col sm:flex-row items-center gap-4 py-2">
                            {/* Donut graphic */}
                            <div className="relative w-40 h-40 flex-shrink-0">
                              <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                  <Pie
                                    data={[
                                      { name: 'Lengkap', value: kokuriLengkap, color: '#10b981' },
                                      { name: 'Kurang', value: kokuriKurang, color: '#f59e0b' },
                                      { name: 'Belum Dinilai', value: kokuriBelum, color: '#ef4444' }
                                    ]}
                                    dataKey="value"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={48}
                                    outerRadius={68}
                                    paddingAngle={totalStudents > 0 ? 3 : 0}
                                  >
                                    {[
                                      { color: '#10b981' },
                                      { color: '#f59e0b' },
                                      { color: '#ef4444' }
                                    ].map((entry, idx) => (
                                      <Cell key={`cell-k-${idx}`} fill={entry.color} />
                                    ))}
                                  </Pie>
                                  <Tooltip formatter={(value) => [`${value} Siswa`]} />
                                </PieChart>
                              </ResponsiveContainer>
                              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-xl font-black text-slate-800 leading-none">{totalStudents}</span>
                                <span className="text-[9px] tracking-widest font-black text-slate-400 mt-1 uppercase">SISWA</span>
                              </div>
                            </div>

                            {/* Legend detail list */}
                            <div className="flex-1 space-y-2.5 w-full">
                              {[
                                { name: 'Lengkap', val: kokuriLengkap, color: 'bg-emerald-500' },
                                { name: 'Kurang', val: kokuriKurang, color: 'bg-amber-500' },
                                { name: 'Belum Dinilai', val: kokuriBelum, color: 'bg-red-500' }
                              ].map((item, idx) => {
                                const pct = totalStudents > 0 ? Math.round((item.val / totalStudents) * 100) : 0;
                                return (
                                  <div key={`leg-k-${idx}`} className="flex justify-between items-center text-xs text-slate-600 font-medium">
                                    <div className="flex items-center gap-2">
                                      <span className={`w-3 h-3 rounded-full ${item.color} flex-shrink-0`} />
                                      <span>{item.name}</span>
                                    </div>
                                    <span className="font-black text-slate-800">
                                      {item.val} <span className="text-neutral-400 font-normal font-mono">({pct}%)</span>
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* STUDENT MONITORING TABLE CARD */}
                    <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden mt-6">
                      <div className="p-5 border-b border-neutral-100 flex justify-between items-center bg-slate-50/50">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-slate-500" />
                          <h3 className="font-bold text-slate-800 text-sm font-display tracking-wider uppercase">Rangkuman Aktivitas Kelas</h3>
                        </div>
                        <span className="bg-indigo-50 text-indigo-700 font-bold px-2.5 py-1 rounded-full text-[10px] tracking-wide border border-indigo-100">
                          {totalStudents} Siswa
                        </span>
                      </div>
                      
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50/75 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                              <th className="py-3 px-4 w-12 text-center text-slate-400">NO</th>
                              <th className="py-3 px-4">IDENTITAS SISWA</th>
                              <th className="py-3 px-4">KELAS</th>
                              <th className="py-3 px-4">PENILAIAN INTRAKURIKULER</th>
                              <th className="py-3 px-4">PENILAIAN KOKURIKULER</th>
                              <th className="py-3 px-4 text-center">AKSI CEPAT</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {classStudents.map((s, idx) => {
                              const intraStatusObj = getIntraStatus(s.id, activeKelasId);
                              const kokuriStatusObj = getKokuriStatus(s.id, activeKelasId);

                              // Pill styles mapping
                              let intraPillStyle = "text-rose-600 bg-rose-50 border-rose-150";
                              if (intraStatusObj.code === "lengkap") intraPillStyle = "text-emerald-700 bg-emerald-50 border-emerald-150";
                              if (intraStatusObj.code === "kurang") intraPillStyle = "text-amber-700 bg-amber-50 border-amber-150";

                              let kokuriPillStyle = "text-rose-600 bg-rose-50 border-rose-150";
                              if (kokuriStatusObj.code === "lengkap") kokuriPillStyle = "text-emerald-700 bg-emerald-50 border-emerald-150";
                              if (kokuriStatusObj.code === "kurang") kokuriPillStyle = "text-amber-700 bg-amber-50 border-amber-150";

                              return (
                                <tr key={s.id} className="hover:bg-slate-50/50 transition duration-150">
                                  <td className="py-3 px-4 text-center font-bold text-slate-400 font-mono">{idx + 1}</td>
                                  <td className="py-3 px-4">
                                    <span className="font-extrabold text-slate-800 uppercase tracking-wide block">{s.namaSiswa}</span>
                                    <span className="text-[10px] text-slate-400 font-semibold font-mono">NISN: {s.nisn || "-"}</span>
                                  </td>
                                  <td className="py-3 px-4">
                                    <span className="font-semibold text-slate-650 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 uppercase text-[10px]">
                                      {visibleKelas.find(k => k.id === s.idKelas)?.namaKelas || "PAUD"}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4">
                                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-bold tracking-wide shadow-2xs ${intraPillStyle}`}>
                                      {intraStatusObj.code === "belum" ? "○" : intraStatusObj.code === "lengkap" ? "✓" : "⚠"} {intraStatusObj.label}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4">
                                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-bold tracking-wide shadow-2xs ${kokuriPillStyle}`}>
                                      {kokuriStatusObj.code === "belum" ? "○" : kokuriStatusObj.code === "lengkap" ? "✓" : "⚠"} {kokuriStatusObj.label}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="flex justify-center items-center gap-2">
                                      <button
                                        onClick={() => {
                                          setActiveTab("nilai");
                                          setNilaiSubTab("intra");
                                          setSelectedKelasFilterIntra(s.idKelas);
                                          setSelectedSiswaIdIntra(s.id);
                                          if (!activeIntraCategoryTab && state.kategoriIntrakurikuler.length > 0) {
                                            setActiveIntraCategoryTab(state.kategoriIntrakurikuler[0].id);
                                          }
                                        }}
                                        className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-150 flex items-center justify-center text-emerald-600 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 hover:shadow-sm transition-all duration-150 cursor-pointer"
                                        title="Isi Nilai Intrakurikuler"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() => {
                                          setActiveTab("nilai");
                                          setNilaiSubTab("kokuri");
                                          setSelectedKelasFilterKokuri(s.idKelas);
                                          setSelectedSiswaIdKokuri(s.id);
                                        }}
                                        className="w-8 h-8 rounded-lg bg-purple-50 border border-purple-150 flex items-center justify-center text-purple-600 hover:bg-purple-600 hover:text-white hover:border-purple-600 hover:shadow-sm transition-all duration-150 cursor-pointer"
                                        title="Isi Nilai Kokurikuler"
                                      >
                                        <Award className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                            {classStudents.length === 0 && (
                              <tr>
                                <td colSpan={6} className="py-10 text-center text-slate-400 italic font-semibold">
                                  Belum ada murid terdaftar dalam kelas ini. Daftarkan murid di menu Siswa.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB B: DATA KELAS */}
          {activeTab === "kelas" && (
            <div className="space-y-6 animate-fade-in no-print">
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 font-display">Data Master Kelas PAUD</h2>
                  <p className="text-xs text-neutral-400">Atur database kelas dan identitas guru wali kelas.</p>
                </div>
                <button
                  onClick={() => {
                    setEditingKelas(null);
                    setKelasForm({ namaKelas: "", waliKelas: "", nuptkNgty: "", waliKelasUid: "", waliKelasEmail: "" });
                    setShowAddKelas(!showAddKelas);
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1 shadow-sm transition"
                >
                  <Plus className="w-4 h-4" /> Tambah Kelas
                </button>
              </div>

              {/* ADD CLASS COLLAPSIBLE FORM */}
              {showAddKelas && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => { if(e.target === e.currentTarget) setShowAddKelas(false); }}>
                  <form onSubmit={handleSaveKelas} className="bg-white p-6 rounded-xl border border-indigo-100 shadow-xl space-y-4 max-w-2xl w-full">
                    <div className="flex items-center gap-2 border-b border-indigo-50 pb-2 mb-2">
                      <span className="text-emerald-600 text-lg">🏫</span>
                      <strong className="text-slate-800 text-sm font-semibold">{editingKelas ? "Edit Kelompok Kelas" : "Tambah Kelompok Kelas Baru"}</strong>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-xs font-medium text-slate-600 mb-1">Nama Kelompok Kelas / Usia *</label>
                        <input
                          type="text"
                          placeholder="Contoh: Kelas Pelangi (A - Usia 4-5 Tahun)"
                          value={kelasForm.namaKelas}
                          onChange={(e) => setKelasForm({ ...kelasForm, namaKelas: e.target.value })}
                          required
                          className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-indigo-600"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-medium text-slate-600 mb-1">Tautkan Akun Guru (Wali Kelas)</label>
                        {(() => {
                          const matchedAccount = allUsersList.find(u =>
                            (kelasForm.waliKelasUid && (
                              u.uid === kelasForm.waliKelasUid ||
                              (u.username && `temp_${u.username.toLowerCase()}` === kelasForm.waliKelasUid.toLowerCase())
                            )) ||
                            (kelasForm.waliKelasEmail && (u.email || "").toLowerCase() === kelasForm.waliKelasEmail.toLowerCase())
                          );
                          const selectedAccountVal = matchedAccount ? (matchedAccount.uid || matchedAccount.email) : "";
                          return (
                            <select
                              value={selectedAccountVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) {
                                  setKelasForm({ ...kelasForm, waliKelasUid: "", waliKelasEmail: "" });
                                  return;
                                }
                                const selectedUsr = allUsersList.find(u => u.uid === val || (u.email || "").toLowerCase() === val.toLowerCase());
                                if (selectedUsr) {
                                  const shouldAutofillName = !kelasForm.waliKelas.trim() || (matchedAccount && kelasForm.waliKelas.trim() === matchedAccount.nama.trim());
                                  setKelasForm({
                                    ...kelasForm,
                                    waliKelasUid: selectedUsr.uid || "",
                                    waliKelasEmail: (selectedUsr.email || "").trim().toLowerCase(),
                                    waliKelas: shouldAutofillName ? selectedUsr.nama : kelasForm.waliKelas
                                  });
                                }
                              }}
                              className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg bg-white focus:outline-indigo-600"
                            >
                              <option value="">-- Belum Ditautkan ke Akun Guru --</option>
                              {allUsersList
                                .filter(u => u.username !== "admin_anchor" && u.email !== "admin_anchor")
                                .map((u, idx) => (
                                  <option key={u.uid || `usr-opt-${idx}`} value={u.uid || u.email}>
                                    {u.nama} ({u.username ? `@${u.username}` : u.email}) — {(u.role || "guru").toUpperCase()}
                                  </option>
                                ))}
                            </select>
                          );
                        })()}
                        <p className="text-[10px] text-slate-400 mt-1">Akun guru yang ditautkan hanya dapat melihat, mengelola, dan menilai siswa di kelas ini.</p>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Nama Wali Kelas *</label>
                        <input
                          type="text"
                          placeholder="Contoh: Ibu Rahma Nuraini, S.Pd."
                          value={kelasForm.waliKelas}
                          onChange={(e) => setKelasForm({ ...kelasForm, waliKelas: e.target.value })}
                          required
                          className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-indigo-600"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">NUPTK / NGTY Wali Kelas</label>
                        <input
                          type="text"
                          placeholder="Masukkan nomor identitas pendidik"
                          value={kelasForm.nuptkNgty}
                          onChange={(e) => setKelasForm({ ...kelasForm, nuptkNgty: e.target.value })}
                          className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-indigo-600"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2 justify-end pt-2">
                      <button
                        type="button"
                        onClick={() => setShowAddKelas(false)}
                        className="px-4 py-2 text-xs border border-slate-200 text-slate-600 rounded-lg hover:bg-slate-50 font-medium"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-semibold"
                      >
                        Simpan Kelas
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* LIST OF CLASSES */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-6 py-4">Nama Kelompok & Usia</th>
                        <th className="px-6 py-4">Wali Kelas & Akun Tertaut</th>
                        <th className="px-6 py-4">NUPTK / NGTY</th>
                        <th className="px-6 py-4 text-center">Jumlah Murid</th>
                        <th className="px-6 py-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {state.kelas.length > 0 ? (
                        state.kelas.map((k, idx) => {
                          const count = state.siswa.filter(s => s.idKelas === k.id).length;
                          const linkedUser = allUsersList.find(u =>
                            (k.waliKelasUid && (
                              u.uid === k.waliKelasUid ||
                              (u.username && `temp_${u.username.toLowerCase()}` === k.waliKelasUid.toLowerCase())
                            )) ||
                            (k.waliKelasEmail && (u.email || "").toLowerCase() === k.waliKelasEmail.toLowerCase())
                          );
                          return (
                            <tr key={k.id || `k-row-${idx}`} className="hover:bg-slate-50/70">
                              <td className="px-6 py-4">
                                <strong className="text-slate-800 block font-medium">{k.namaKelas}</strong>
                                <span className="text-[10px] text-slate-400">ID Kelas: {k.id}</span>
                              </td>
                              <td className="px-6 py-4 text-slate-700 font-medium">
                                <div>{k.waliKelas}</div>
                                {linkedUser ? (
                                  <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                                    Akun: {linkedUser.username ? `@${linkedUser.username}` : linkedUser.email}
                                  </span>
                                ) : (k.waliKelasEmail || k.waliKelasUid) ? (
                                  <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                                    Akun: {k.waliKelasEmail || k.waliKelasUid}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold">
                                    Belum ditautkan ke akun
                                  </span>
                                )}
                              </td>
                              <td className="px-6 py-4 text-slate-500 font-mono text-xs">{k.nuptkNgty || "-"}</td>
                              <td className="px-6 py-4 text-center">
                                <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-full font-bold text-xs">{count} Siswa</span>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <div className="inline-flex gap-2">
                                  <button
                                    onClick={() => {
                                      setEditingKelas(k);
                                      setKelasForm({
                                        namaKelas: k.namaKelas,
                                        waliKelas: k.waliKelas,
                                        nuptkNgty: k.nuptkNgty,
                                        waliKelasUid: k.waliKelasUid || "",
                                        waliKelasEmail: k.waliKelasEmail || ""
                                      });
                                      setShowAddKelas(true);
                                    }}
                                    className="text-slate-600 hover:text-emerald-600 p-1 rounded hover:bg-slate-100"
                                    title="Edit Kelas"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteKelas(k.id)}
                                    className="text-slate-400 hover:text-red-600 p-1 rounded hover:bg-red-50"
                                    title="Hapus Kelas"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr key="empty-kelas">
                          <td colSpan={5} className="text-center py-8 text-slate-400">Belum ada kelompok kelas. Kelola kelas baru dengan tombol Tambah Kelas.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* TAB C: DATA SISWA */}
          {activeTab === "siswa" && (
            <div className="space-y-6 animate-fade-in no-print">
              <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 font-display">Data Master Siswa PAUD</h2>
                  <p className="text-xs text-neutral-400">Kelola identitas, biodata fisik anak didik, serta pendaftaran kelas.</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => handleExportSiswa()}
                    className="bg-indigo-100 hover:bg-indigo-200 text-indigo-700 px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-1 shadow-sm transition"
                  >
                    <Download className="w-4 h-4" /> Export Excel
                  </button>
                  <div className="relative">
                    <input
                      type="file"
                      accept=".xlsx, .xls"
                      ref={fileInputRef}
                      onChange={handleImportSiswa}
                      className="hidden"
                    />
                    <button
                      onClick={() => {
                        if (!isAdmin && visibleKelas.length === 0) {
                          showToast("Akun Anda belum ditautkan ke kelas manapun. Hubungi Admin untuk menautkan kelas Anda.", "error");
                          return;
                        }
                        fileInputRef.current?.click();
                      }}
                      disabled={!isAdmin && visibleKelas.length === 0}
                      className="bg-emerald-100 hover:bg-emerald-200 text-emerald-700 px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-1 shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Upload className="w-4 h-4" /> Import Excel
                    </button>
                  </div>
                  <button
                    onClick={() => {
                      if (!isAdmin && visibleKelas.length === 0) {
                        showToast("Akun Anda belum ditautkan ke kelas manapun. Hubungi Admin untuk menautkan kelas Anda.", "error");
                        return;
                      }
                      setEditingSiswa(null);
                      setSiswaForm({
                        namaSiswa: "", nisn: "", alamat: "", namaAyah: "", pekerjaanAyah: "", namaIbu: "", pekerjaanIbu: "",
                        noHp: "", tglLahir: "", tempatLahir: "", jenisKelamin: "Laki-laki", anakKe: 1, tb: "100", bb: "15", agama: "Islam",
                        idKelas: (selectedKelasFilter && visibleKelasIds.has(selectedKelasFilter)) ? selectedKelasFilter : (visibleKelas[0]?.id || "")
                      });
                      setShowAddSiswa(!showAddSiswa);
                    }}
                    disabled={!isAdmin && visibleKelas.length === 0}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1 shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-4 h-4" /> Registrasi Siswa Baru
                  </button>
                </div>
              </div>

              {!isAdmin && kelasLoaded && visibleKelas.length === 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-amber-800 shadow-sm">
                  <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed">
                    <strong className="block text-sm text-amber-900 mb-0.5">Belum Ada Kelas yang Ditautkan ke Akun Anda</strong>
                    Hubungi Admin Sekolah untuk menautkan akun Anda sebagai wali kelas di menu <strong>Data Kelas</strong> agar Anda dapat melihat dan mengelola data siswa kelas Anda.
                  </div>
                </div>
              )}

              {/* REGISTER / EDIT SISWA FORM MODAL */}
              {showAddSiswa && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                  <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in duration-200">
                    <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                      <div className="flex items-center gap-2">
                      <Users className="text-emerald-600 w-5 h-5" />
                        <h3 className="text-slate-800 font-bold font-display">{editingSiswa ? "Ubah Biodata Siswa" : "Registrasi Siswa Baru"}</h3>
                      </div>
                      <button 
                        onClick={() => setShowAddSiswa(false)}
                        className="p-2 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-600 transition cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto p-6">
                      <form id="siswa-form" onSubmit={handleSaveSiswa} className="space-y-6">
                        {/* IDENTITAS ANAK */}
                        <div>
                          <div className="mb-4 text-xs font-bold text-indigo-600 tracking-wider uppercase flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center text-[10px]">A</span>
                            IDENTITAS ANAK
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Lengkap Murid *</label>
                              <input
                                type="text"
                                placeholder="Nama Lengkap"
                                value={siswaForm.namaSiswa}
                                onChange={(e) => setSiswaForm({ ...siswaForm, namaSiswa: e.target.value })}
                                required
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">NISN</label>
                              <input
                                type="text"
                                placeholder="Nomor Induk Siswa"
                                value={siswaForm.nisn}
                                onChange={(e) => setSiswaForm({ ...siswaForm, nisn: e.target.value })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Kelas Tingkat PAUD *</label>
                              <select
                                value={siswaForm.idKelas}
                                onChange={(e) => setSiswaForm({ ...siswaForm, idKelas: e.target.value })}
                                required
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
                              >
                                <option value="">-- Pilih Kelas --</option>
                                {visibleKelas.map(k => (
                                  <option key={k.id} value={k.id}>{k.namaKelas}</option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Tempat Lahir</label>
                              <input
                                type="text"
                                placeholder="Kota Lahir"
                                value={siswaForm.tempatLahir}
                                onChange={(e) => setSiswaForm({ ...siswaForm, tempatLahir: e.target.value })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Tanggal Lahir</label>
                              <input
                                type="date"
                                value={siswaForm.tglLahir}
                                onChange={(e) => setSiswaForm({ ...siswaForm, tglLahir: e.target.value })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Jenis Kelamin</label>
                              <select
                                value={siswaForm.jenisKelamin}
                                onChange={(e) => setSiswaForm({ ...siswaForm, jenisKelamin: e.target.value })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
                              >
                                <option value="Laki-laki">Laki-laki</option>
                                <option value="Perempuan">Perempuan</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Agama</label>
                              <select
                                value={siswaForm.agama}
                                onChange={(e) => setSiswaForm({ ...siswaForm, agama: e.target.value })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
                              >
                                <option value="Islam">Islam</option>
                                <option value="Kristen">Kristen</option>
                                <option value="Katolik">Katolik</option>
                                <option value="Hindu">Hindu</option>
                                <option value="Budha">Buddha</option>
                                <option value="Konghucu">Konghucu</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Anak Ke-</label>
                              <input
                                type="number"
                                min="1"
                                value={siswaForm.anakKe}
                                onChange={(e) => setSiswaForm({ ...siswaForm, anakKe: Number(e.target.value) })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">TB (cm)</label>
                                <input
                                  type="text"
                                  placeholder="95"
                                  value={siswaForm.tb}
                                  onChange={(e) => setSiswaForm({ ...siswaForm, tb: e.target.value })}
                                  className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">BB (kg)</label>
                                <input
                                  type="text"
                                  placeholder="15"
                                  value={siswaForm.bb}
                                  onChange={(e) => setSiswaForm({ ...siswaForm, bb: e.target.value })}
                                  className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                                />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* DATA ORANG TUA */}
                        <div>
                          <div className="mb-4 text-xs font-bold text-indigo-600 tracking-wider uppercase flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center text-[10px]">B</span>
                            DATA ORANG TUA
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Ayah</label>
                              <input
                                type="text"
                                placeholder="Nama Ayah"
                                value={siswaForm.namaAyah}
                                onChange={(e) => setSiswaForm({ ...siswaForm, namaAyah: e.target.value })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Pekerjaan Ayah</label>
                              <input
                                type="text"
                                placeholder="Pekerjaan Ayah"
                                value={siswaForm.pekerjaanAyah}
                                onChange={(e) => setSiswaForm({ ...siswaForm, pekerjaanAyah: e.target.value })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">No. Telp / HP</label>
                              <input
                                type="text"
                                placeholder="08123xxxx"
                                value={siswaForm.noHp}
                                onChange={(e) => setSiswaForm({ ...siswaForm, noHp: e.target.value })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>
                            
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Ibu</label>
                              <input
                                type="text"
                                placeholder="Nama Ibu"
                                value={siswaForm.namaIbu}
                                onChange={(e) => setSiswaForm({ ...siswaForm, namaIbu: e.target.value })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Pekerjaan Ibu</label>
                              <input
                                type="text"
                                placeholder="Pekerjaan Ibu"
                                value={siswaForm.pekerjaanIbu}
                                onChange={(e) => setSiswaForm({ ...siswaForm, pekerjaanIbu: e.target.value })}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>

                            <div className="md:col-span-3">
                              <label className="block text-xs font-semibold text-slate-600 mb-1">Alamat Rumah Lengkap</label>
                              <textarea
                                placeholder="Tuliskan alamat tinggal lengkap beserta kelurahan, kecamatan, kota"
                                value={siswaForm.alamat}
                                onChange={(e) => setSiswaForm({ ...siswaForm, alamat: e.target.value })}
                                rows={2}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
                              ></textarea>
                            </div>
                          </div>
                        </div>
                      </form>
                    </div>

                    <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setShowAddSiswa(false)}
                        className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200 rounded-xl transition cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        form="siswa-form"
                        className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-md shadow-emerald-100 transition flex items-center gap-2 cursor-pointer"
                      >
                        <Save className="w-4 h-4" />
                        {editingSiswa ? "Simpan Perubahan" : "Simpan Data Siswa"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* FILTER BAR */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                  
                  <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 bg-white w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    <input
                      type="text"
                      placeholder="Cari siswa, NIK, ortu..."
                      value={searchSiswa}
                      onChange={(e) => setSearchSiswa(e.target.value)}
                      className="text-xs bg-transparent py-2 focus:outline-none w-full"
                    />
                  </div>

                  {!isAdmin ? (
                    visibleKelas.length === 0 ? (
                      <div className="text-xs bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg text-amber-700 font-semibold flex items-center gap-1.5 shadow-sm">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Belum ada kelas ditautkan
                      </div>
                    ) : visibleKelas.length === 1 ? (
                      <div className="text-xs bg-indigo-50 border border-indigo-150 px-3 py-2 rounded-lg text-indigo-700 font-semibold flex items-center gap-1.5 shadow-sm">
                        <GraduationCap className="w-3.5 h-3.5" />
                        Kelas Anda: {visibleKelas[0].namaKelas}
                      </div>
                    ) : (
                      <select
                        value={selectedKelasFilter}
                        onChange={(e) => setSelectedKelasFilter(e.target.value)}
                        className="text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium shadow-sm transition focus:ring-1 focus:ring-indigo-500"
                      >
                        {visibleKelas.map((k, idx) => (
                          <option key={k.id || `k-opt2-${idx}`} value={k.id}>{k.namaKelas}</option>
                        ))}
                      </select>
                    )
                  ) : (
                    <select
                      value={selectedKelasFilter}
                      onChange={(e) => setSelectedKelasFilter(e.target.value)}
                      className="text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium shadow-sm transition focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="">Semua Kelompok Kelas</option>
                      {state.kelas.map((k, idx) => (
                        <option key={k.id || `k-opt2-${idx}`} value={k.id}>{k.namaKelas}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="text-xs text-slate-500">
                  Menampilkan <strong>{filteredSiswa.length}</strong> dari <strong>{visibleSiswa.length}</strong> total murid.
                </div>
              </div>

              {/* LIST OF STUDENTS */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-6 py-4">NISN</th>
                        <th className="px-6 py-4">Nama Siswa</th>
                        <th className="px-6 py-4">Kelas</th>
                        <th className="px-6 py-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSiswa.length > 0 ? (
                        filteredSiswa.map((s, idx) => (
                          <tr key={s.id || `s-row-${idx}`} className="hover:bg-slate-50/70">
                            <td className="px-6 py-4 font-mono text-sm">
                              {s.nisn || "-"}
                            </td>
                            <td className="px-6 py-4">
                              <strong className="text-slate-800 block font-medium">{s.namaSiswa}</strong>
                            </td>
                            <td className="px-6 py-4">
                              <span className="text-xs bg-indigo-50 text-indigo-800 px-2.5 py-1 rounded-md font-semibold">
                                {getSiswaClassLabel(s.idKelas)}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="inline-flex gap-2">
                                <button
                                  onClick={() => {
                                    setEditingSiswa(s);
                                    setSiswaForm(s);
                                    setShowAddSiswa(true);
                                    window.scrollTo({ top: 0, behavior: "smooth" });
                                  }}
                                  className="text-slate-600 hover:text-emerald-600 p-1.5 rounded hover:bg-slate-100"
                                  title="Edit Biodata"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => setSiswaToDelete(s)}
                                  className="text-slate-400 hover:text-red-600 p-1.5 rounded hover:bg-red-50"
                                  title="Hapus Siswa"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr key="empty-siswa">
                          <td colSpan={5} className="text-center py-8 text-slate-400">Tidak ada data siswa yang cocok dengan filter.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* TAB D: INTRAKURIKULER CAPAIAN */}
          {activeTab === "intra" && (
            <div className="space-y-6 animate-fade-in no-print">
              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 font-display">Kurikulum Intrakurikuler PAUD</h2>
                  <p className="text-xs text-neutral-400 font-medium">Pengelolaan Capaian & Tujuan Pembelajaran (TP) per kelompok kelas usia.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setShowAddKategori(true);
                      setEditingKategori(null);
                      setKategoriForm({ namaKategori: "" });
                    }}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1 shadow-sm transition"
                  >
                    <Folder className="w-4 h-4" /> Kelola Kategori
                  </button>
                  <button
                    onClick={() => {
                      setTpForm({ idKategori: state.kategoriIntrakurikuler[0]?.id || "KAT-01", deskripsi: "", idKelas: selectedKelasFilterIntra || visibleKelas[0]?.id || "", aktivitasMetode: "" });
                      setEditingTp(null);
                      setShowAddTp(true);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1 shadow-sm transition"
                  >
                    <Plus className="w-4 h-4" /> Tambah TP
                  </button>
                </div>
              </div>

              {/* CLASS FILTER SECTION */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-600">Filter Kelompok Kelas:</span>
                {!isAdmin && visibleKelas.length <= 1 ? (
                  <div className="text-xs bg-emerald-50 border border-emerald-150 px-3 py-2 rounded-lg text-emerald-700 font-semibold flex items-center gap-1.5 shadow-sm">
                    <GraduationCap className="w-3.5 h-3.5" />
                    Kelas Anda: {visibleKelas[0]?.namaKelas || "Belum ada kelas ditautkan"}
                  </div>
                ) : (
                  <select
                    value={selectedKelasFilterIntra}
                    onChange={(e) => setSelectedKelasFilterIntra(e.target.value)}
                    className="text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium"
                  >
                    {visibleKelas.map((k, idx) => (
                      <option key={k.id || `k-opt3-${idx}`} value={k.id}>{k.namaKelas}</option>
                    ))}
                  </select>
                )}
              </div>

              {/* The TP and Category forms will be rendered at the bottom as modals */}


              {/* LIST BY CATEGORIES */}
              {state.kategoriIntrakurikuler.map((kat, katIdx) => {
                const classTps = visibleTps.filter(tp => tp.idKategori === kat.id && tp.idKelas === selectedKelasFilterIntra);
                return (
                  <div key={kat.id || `kat-list-${katIdx}`} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 flex justify-between items-center">
                      <div className="flex items-center gap-3">
                        <strong className="text-slate-800 text-sm font-semibold">{kat.namaKategori}</strong>
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold uppercase">{classTps.length} TP</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditingKategori(kat);
                            setKategoriForm({ namaKategori: kat.namaKategori });
                            setShowAddKategori(true);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="text-slate-400 hover:text-emerald-600 p-1.5 rounded-md hover:bg-white transition shadow-sm"
                          title="Ubah Kategori"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setKategoriToDelete(kat)}
                          className="text-slate-400 hover:text-red-600 p-1.5 rounded-md hover:bg-white transition shadow-sm"
                          title="Hapus Kategori"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-4 overflow-x-auto">
                      {classTps.length > 0 ? (
                        <table className="w-full text-left text-xs border border-slate-150 rounded-lg overflow-hidden border-collapse">
                          <thead>
                            <tr className="bg-slate-50 text-slate-700 border-b border-slate-150">
                              <th className="px-4 py-3 w-12 text-center font-bold font-display">No.</th>
                              <th className="px-4 py-3 font-semibold font-display">Deskripsi Tujuan Pembelajaran</th>
                              <th className="px-4 py-3 font-semibold font-display">Aktivitas / Metode</th>
                              <th className="px-4 py-3 text-center font-semibold font-display w-24">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
                            {classTps.map((tp, idx) => (
                              <tr key={tp.id || `tp-row-manage-${idx}`} className="hover:bg-slate-50/50 transition-colors">
                                <td className="px-4 py-3 text-center font-mono font-semibold text-slate-400">#{idx + 1}</td>
                                <td className="px-4 py-3 leading-relaxed font-sans text-slate-800 font-medium">{tp.deskripsi}</td>
                                <td className="px-4 py-3 leading-relaxed font-sans text-slate-600 bg-slate-50/30">{tp.aktivitasMetode || "-"}</td>
                                <td className="px-4 py-3 text-center">
                                  <div className="flex items-center justify-center gap-2">
                                    <button
                                      onClick={() => {
                                        setEditingTp(tp);
                                        setTpForm({
                                          idKategori: tp.idKategori,
                                          deskripsi: tp.deskripsi,
                                          idKelas: tp.idKelas,
                                          aktivitasMetode: tp.aktivitasMetode || ""
                                        });
                                        setShowAddTp(true);
                                        window.scrollTo({ top: 0, behavior: "smooth" });
                                      }}
                                      className="text-slate-400 hover:text-emerald-600 p-1.5 rounded-lg hover:bg-emerald-50 transition-colors"
                                      title="Ubah TP"
                                    >
                                      <Edit3 className="w-4 h-4" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteTp(tp)}
                                      className="text-slate-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                                      title="Hapus TP"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="text-center py-6 text-xs text-neutral-400">Belum ada tujuan pembelajaran terdaftar pada kategori ini khusus kelas terpilih.</div>
                      )}
                    </div>
                  </div>
                );
              })}

            </div>
          )}

          {/* TAB E: KOKURIKULER CAPAIAN */}
          {activeTab === "kokuri" && (
            <div className="space-y-6 animate-fade-in no-print">
              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 font-display">Kurikulum Kokurikuler (Projek Penguatan Projek Profil Pancasila - P5)</h2>
                  <p className="text-xs text-neutral-400 font-medium">Kelola daftar Subdimensi projek berdasarkan Kelas yang diampu.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setShowAddLabel(true);
                      setEditingLabel(null);
                      setLabelForm({ namaLabel: "", order: state.labelP5.length + 1 });
                    }}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1 shadow-sm transition"
                  >
                    <Settings className="w-4 h-4" /> Kelola Label Capaian
                  </button>
                  <button
                    onClick={() => {
                      setSubForm({ namaSubdimensi: "", idKelas: selectedKelasFilterKokuri || visibleKelas[0]?.id || "", descBerkembang: "", descCakap: "", descMahir: "", capaian: {} });
                      setEditingSub(null);
                      setShowAddSub(true);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1 shadow-sm transition"
                  >
                    <Plus className="w-4 h-4" /> Tambah Subdimensi Projek
                  </button>
                </div>
              </div>

              {/* CLASS SEGREGATOR */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-600">Filter Kelompok Kelas:</span>
                {!isAdmin && visibleKelas.length <= 1 ? (
                  <div className="text-xs bg-indigo-50 border border-indigo-150 px-3 py-2 rounded-lg text-indigo-700 font-semibold flex items-center gap-1.5 shadow-sm">
                    <GraduationCap className="w-3.5 h-3.5" />
                    Kelas Anda: {visibleKelas[0]?.namaKelas || "Belum ada kelas ditautkan"}
                  </div>
                ) : (
                  <select
                    value={selectedKelasFilterKokuri}
                    onChange={(e) => setSelectedKelasFilterKokuri(e.target.value)}
                    className="text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium"
                  >
                    {visibleKelas.map((k, idx) => (
                      <option key={k.id || `k-opt5-${idx}`} value={k.id}>{k.namaKelas}</option>
                    ))}
                  </select>
                )}
              </div>

              {/* The Subdimensi form will be rendered at the bottom as a modal */}

              {/* LIST SUBDIMENSI */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 flex justify-between items-center">
                  <strong className="text-slate-800 text-sm font-semibold">Subdimensi Kokurikuler Kelas - Indikator Capaian</strong>
                  <div className="flex gap-2">
                    {state.labelP5.map(lbl => (
                      <span key={lbl.id} className="text-[10px] font-bold bg-white border border-slate-200 px-2 py-0.5 rounded text-slate-500">{lbl.namaLabel}</span>
                    ))}
                  </div>
                </div>

                <div className="p-5">
                  {visibleSubs.filter(s => s.idKelas === selectedKelasFilterKokuri).length > 0 ? (
                    <div className="space-y-4">
                      {visibleSubs
                        .filter(s => s.idKelas === selectedKelasFilterKokuri)
                        .map((sub, idx) => (
                          <div key={sub.id || `sub-div-${idx}`} className="flex justify-between items-start gap-4 p-4 border border-slate-150 rounded-xl bg-white shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex-1 space-y-3">
                              <div className="flex items-center gap-3">
                                <span className="font-mono text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">Sub #{idx + 1}</span>
                                <h4 className="text-sm font-bold text-slate-800 leading-relaxed">{sub.namaSubdimensi}</h4>
                              </div>
                              
                              <div className={`grid grid-cols-1 ${
                                state.labelP5.length === 1 ? "md:grid-cols-1" :
                                state.labelP5.length === 2 ? "md:grid-cols-2" :
                                state.labelP5.length >= 4 ? "md:grid-cols-4" : "md:grid-cols-3"
                              } gap-3`}>
                                {state.labelP5.map((label) => {
                                  const colors = [
                                    { bg: "bg-emerald-500", text: "text-emerald-700", border: "border-emerald-100", light: "bg-emerald-50/50" },
                                    { bg: "bg-sky-500", text: "text-sky-700", border: "border-sky-100", light: "bg-sky-50/50" },
                                    { bg: "bg-indigo-500", text: "text-indigo-700", border: "border-indigo-100", light: "bg-indigo-50/50" },
                                    { bg: "bg-amber-500", text: "text-amber-700", border: "border-amber-100", light: "bg-amber-50/50" },
                                    { bg: "bg-rose-500", text: "text-rose-700", border: "border-rose-100", light: "bg-rose-50/50" },
                                  ];
                                  const rawIdx = ((Number(label.order) || 1) - 1) % colors.length;
                                  const color = colors[rawIdx < 0 ? rawIdx + colors.length : rawIdx] || colors[0];
                                  const desc = sub.capaian?.[label.id] || (label.namaLabel === "Berkembang" ? sub.descBerkembang : label.namaLabel === "Cakap" ? sub.descCakap : label.namaLabel === "Mahir" ? sub.descMahir : "");
                                  
                                  return (
                                    <div key={label.id} className={`${color.light} p-2.5 rounded-lg border ${color.border}`}>
                                      <span className={`block text-[10px] font-bold ${color.text} uppercase tracking-wider mb-1`}>{label.namaLabel}</span>
                                      <p className="text-[11px] text-slate-600 leading-relaxed italic">{desc || "-"}</p>
                                    </div>
                                  );
                                })}
                                {state.labelP5.length === 0 && (
                                  <div className="col-span-full py-4 text-center text-slate-400 text-xs italic">
                                    Belum ada label capaian terdaftar.
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 flex-shrink-0 pt-1">
                              <button
                                onClick={() => {
                                  setEditingSub(sub);
                                  setSubForm({ 
                                    namaSubdimensi: sub.namaSubdimensi, 
                                    idKelas: sub.idKelas,
                                    descBerkembang: sub.descBerkembang || "",
                                    descCakap: sub.descCakap || "",
                                    descMahir: sub.descMahir || "",
                                    capaian: sub.capaian || {}
                                  });
                                  setShowAddSub(true);
                                }}
                                className="text-slate-400 hover:text-emerald-600 p-2 rounded-lg hover:bg-emerald-50 transition-colors"
                                title="Ubah Subdimensi"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => setSubToDelete(sub)}
                                className="text-slate-400 hover:text-red-500 p-2 rounded-lg hover:bg-rose-50 transition-colors"
                                title="Hapus Subdimensi"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-sm text-neutral-400">Belum ada deskripsi subdimensi Kokurikuler terdaftar untuk kelompok kelas terpilih.</div>
                  )}
                </div>
              </div>

            </div>
          )}

          {/* TAB F: INPUT NILAI & ATTENDANCE */}
          {activeTab === "nilai" && (
            <div className="space-y-6 animate-fade-in no-print">
              
              {/* CORE INPUT PANEL: 1. INTRA */}
              {nilaiSubTab === "intra" && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-bold text-slate-800 text-base font-display">1. Lembar Penilaian Intrakurikuler</h3>
                    <p className="text-xs text-neutral-400 font-sans">Input kriteria nilai perkembangan anak didik berdasarkan Tujuan Pembelajaran (TP).</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {!isAdmin && visibleKelas.length === 0 ? (
                      <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 shadow-sm flex items-center gap-2 text-amber-800 text-xs font-semibold">
                        <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0" />
                        <span>Akun Anda belum ditautkan ke kelas manapun. Hubungi Admin di Data Kelas.</span>
                      </div>
                    ) : !isAdmin && visibleKelas.length === 1 ? (
                      <div className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-100 shadow-sm flex flex-col gap-1.5 justify-center">
                        <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider">Kelas yang Diampu</span>
                        <div className="text-sm font-extrabold text-indigo-900 flex items-center gap-1.5">
                          <GraduationCap className="w-4 h-4 text-indigo-600" />
                          {visibleKelas[0].namaKelas}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-2">
                        <span className="text-xs font-semibold text-slate-600">Langkah 1: Pilih Kelompok Kelas</span>
                        <select
                          value={selectedKelasFilterIntra}
                          onChange={(e) => {
                            setSelectedKelasFilterIntra(e.target.value);
                            setSelectedSiswaIdIntra(""); // Reset student on class change
                          }}
                          className="text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium focus:outline-indigo-600"
                        >
                          {isAdmin && <option value="">-- Pilih Kelas --</option>}
                          {visibleKelas.map((k, idx) => (
                            <option key={k.id || `k-opt7-${idx}`} value={k.id}>{k.namaKelas}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-2">
                      <span className="text-xs font-semibold text-slate-600">Langkah 2: Pilih Nama Siswa</span>
                      <select
                        value={selectedSiswaIdIntra}
                        onChange={(e) => setSelectedSiswaIdIntra(e.target.value)}
                        className="text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium focus:outline-indigo-600"
                        disabled={!selectedKelasFilterIntra}
                      >
                        <option value="">-- Pilih Siswa --</option>
                        {visibleSiswa.filter(s => s.idKelas === selectedKelasFilterIntra).map((s, idx) => (
                          <option key={s.id || `s-opt-i-${idx}`} value={s.id}>{s.namaSiswa}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* ACTIVE STUDENT EVAL LIST */}
                  {selectedSiswaIdIntra ? (
                    <div className="space-y-4">
                      {(() => {
                        const s = visibleSiswa.find(siswa => siswa.id === selectedSiswaIdIntra);
                        if (!s) return null;
                        const classTps = visibleTps.filter(tp => tp.idKelas === selectedKelasFilterIntra);

                        // Determine the first category that actually has TP data for this selected class
                        const firstKatWithTps = state.kategoriIntrakurikuler.find(kat => classTps.some(tp => tp.idKategori === kat.id));
                        const fallbackKatId = firstKatWithTps ? firstKatWithTps.id : (state.kategoriIntrakurikuler[0]?.id || "");
                        const hasTpsForActiveTab = classTps.some(tp => tp.idKategori === activeIntraCategoryTab);
                        const currentActiveKatId = (activeIntraCategoryTab && hasTpsForActiveTab) ? activeIntraCategoryTab : fallbackKatId;

                        return (
                          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-6 font-sans">
                            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                              <div>
                                <h4 className="text-lg font-bold text-indigo-950 font-display">{s.namaSiswa}</h4>
                                <span className="text-[10px] text-slate-400 block uppercase font-bold tracking-widest">Penilaian Capaian Belajar</span>
                              </div>
                              <span className="text-xs font-mono font-medium text-slate-400 bg-slate-50 px-2 py-1 rounded border border-slate-100">NISN: {s.nisn}</span>
                            </div>

                            {classTps.length > 0 ? (
                              <div className="space-y-6 animate-fadeIn">
                                {/* CATEGORY TABS SELECTOR */}
                                <div className="flex flex-wrap gap-1 border-b border-slate-200">
                                  {state.kategoriIntrakurikuler.map((kat, katIdx) => {
                                    const catTps = classTps.filter(tp => tp.idKategori === kat.id);
                                    if (catTps.length === 0) return null;
                                    
                                    const isTabActive = currentActiveKatId === kat.id;
                                    const count = catTps.length;

                                    return (
                                      <button
                                        key={kat.id}
                                        type="button"
                                        onClick={() => setActiveIntraCategoryTab(kat.id)}
                                        className={`px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
                                          isTabActive 
                                            ? "border-[#086B00] text-[#086B00] bg-emerald-50/20 font-bold" 
                                            : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                                        }`}
                                      >
                                        <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold font-mono transition-colors ${
                                          isTabActive ? "bg-[#086B00] text-white" : "bg-slate-100 text-slate-600"
                                        }`}>
                                          {katIdx + 1}
                                        </span>
                                        <span className="truncate max-w-[150px] sm:max-w-xs">{kat.namaKategori}</span>
                                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                          isTabActive ? "bg-[#086B00] text-white" : "bg-slate-200 text-slate-500"
                                        }`}>
                                          {count} TP
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>

                                {/* ACTIVE CATEGORY CONTENT COMPONENT */}
                                {(() => {
                                  const kat = state.kategoriIntrakurikuler.find(k => k.id === currentActiveKatId);
                                  if (!kat) return null;

                                  const catTps = classTps.filter(tp => tp.idKategori === kat.id);
                                  if (catTps.length === 0) {
                                    return (
                                      <div className="text-center py-8 text-xs text-slate-400">
                                        Tidak ada Tujuan Pembelajaran yang terdaftar untuk kategori ini pada kelompok kelas aktif.
                                      </div>
                                    );
                                  }

                                  const katIdx = state.kategoriIntrakurikuler.findIndex(k => k.id === kat.id);
                                  const catAssessment = state.nilaiIntrakurikuler.find(n => n.idSiswa === s.id && n.idTp === kat.id);
                                  const currentCatDesc = catAssessment?.deskripsi || "";
                                  const isGenerating = generatingAiItem === kat.id;
                                  const hasAnyGrades = catTps.some(tp => state.nilaiIntrakurikuler.find(n => n.idSiswa === s.id && n.idTp === tp.id)?.nilai);

                                  return (
                                    <div key={kat.id} className="bg-slate-50/40 p-5 rounded-2xl border border-slate-150 space-y-4 shadow-sm animate-fadeIn">
                                      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                                        <span className="w-6 h-6 rounded-full bg-emerald-50 text-[#086B00] flex items-center justify-center text-xs font-bold font-mono shadow-sm">
                                          {katIdx + 1}
                                        </span>
                                        <h5 className="text-sm font-bold text-slate-800 font-display">
                                          {kat.namaKategori}
                                        </h5>
                                      </div>

                                      <div className="space-y-3 pl-1 font-sans">
                                        {catTps.map((tp, tpIdx) => {
                                          const assessment = state.nilaiIntrakurikuler.find(n => n.idSiswa === s.id && n.idTp === tp.id);
                                          const currentGrade = assessment?.nilai || "";

                                          return (
                                            <div key={tp.id} className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 last:border-0 last:pb-0">
                                              <div className="flex-1">
                                                <p className="text-sm font-semibold text-slate-700 leading-relaxed">
                                                  <span className="text-[#086B00] font-bold mr-1.5 font-mono">TP-{tpIdx + 1}</span>
                                                  {tp.deskripsi}
                                                </p>
                                                {tp.aktivitasMetode && (
                                                  <p className="text-xs text-slate-400 italic mt-1">Metode: {tp.aktivitasMetode}</p>
                                                )}
                                              </div>

                                              <div className="flex-shrink-0">
                                                <div className="bg-white p-1 rounded-xl border border-slate-200 inline-flex gap-1 shadow-sm">
                                                  {state.labelP5.map((lbl) => (
                                                    <button
                                                      key={lbl.id}
                                                      type="button"
                                                      onClick={() => handleSetGradeIntra(s.id, tp.id, currentGrade === lbl.namaLabel ? "" : lbl.namaLabel)}
                                                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                                                        currentGrade === lbl.namaLabel 
                                                          ? "bg-[#086B00] text-white shadow-sm" 
                                                          : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                                                      }`}
                                                    >
                                                      {lbl.namaLabel}
                                                    </button>
                                                  ))}
                                                </div>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>

                                      {/* Aggregated Description Textbox for Category */}
                                      <div className="space-y-2 pt-2 border-t border-slate-100">
                                        <div className="flex items-center justify-between font-sans">
                                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                                            Narasi Rekapitulasi - {kat.namaKategori}
                                          </label>
                                          <span className="text-[11px] text-slate-400 font-medium font-sans">Rekap aspek</span>
                                        </div>

                                        <div className="relative group quill-editor-wrapper">
                                          <div className="bg-white rounded-xl overflow-hidden border border-slate-200 focus-within:ring-2 focus-within:ring-emerald-600 transition-all">
                                            <ReactQuill
                                              key={`quill-intra-${s.id}-${kat.id}`}
                                              theme="snow"
                                              value={currentCatDesc}
                                              onChange={(val, _delta, source) => {
                                                if (source === "user") {
                                                  handleUpdateDescriptionIntra(s.id, kat.id, val);
                                                }
                                              }}
                                              modules={quillModules}
                                              formats={quillFormats}
                                              placeholder={`Tuliskan deskripsi narasi perkembangan gabungan (rekap) untuk aspek ${kat.namaKategori}...`}
                                              className="bg-white min-h-[150px]"
                                            />
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => composeAiItemText(s.id, kat.id, "intra")}
                                            disabled={!hasAnyGrades || isGenerating}
                                            title={hasAnyGrades ? "Tulis rekap deskripsi otomatis dengan AI" : "Beri minimal satu predikat TP di atas untuk mengaktifkan AI"}
                                            className="absolute right-2 top-2 p-2 rounded-lg bg-emerald-50 text-[#086B00] hover:bg-[#086B00] hover:text-white transition-all disabled:opacity-30 disabled:cursor-not-allowed shadow-sm border border-emerald-100 cursor-pointer z-10"
                                          >
                                            {isGenerating ? (
                                              <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                                            ) : (
                                              <Sparkles className="w-3.5 h-3.5" />
                                            )}
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })()}
                              </div>
                            ) : (
                              <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                <Search className="w-8 h-8 mx-auto mb-2 opacity-20" />
                                <p className="text-sm font-medium">Belum ada TP terdaftar untuk kelas ini.</p>
                                <p className="text-xs">Atur di tab Intrakurikuler Manajemen.</p>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="bg-white p-12 rounded-2xl border border-dashed border-slate-200 text-center space-y-3">
                      <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto text-slate-300">
                        <Users className="w-8 h-8" />
                      </div>
                      <div className="max-w-xs mx-auto">
                        <h4 className="font-bold text-slate-700">Pilih Siswa Terlebih Dahulu</h4>
                        <p className="text-xs text-slate-400 leading-relaxed">Silakan pilih kelompok kelas dan nama siswa untuk mulai memberikan penilaian terarah.</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CORE INPUT PANEL: 2. KOKURI */}
              {nilaiSubTab === "kokuri" && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-bold text-slate-800 text-base font-display">2. Lembar Penilaian Projek K-Merdeka (P5 Kokurikuler)</h3>
                    <p className="text-xs text-neutral-400 font-sans">Input capaian murid pada komponen Projek P5 berdasarkan subdimensi kurikulum.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {!isAdmin && visibleKelas.length === 0 ? (
                      <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 shadow-sm flex items-center gap-2 text-amber-800 text-xs font-semibold">
                        <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0" />
                        <span>Akun Anda belum ditautkan ke kelas manapun. Hubungi Admin di Data Kelas.</span>
                      </div>
                    ) : !isAdmin && visibleKelas.length === 1 ? (
                      <div className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-100 shadow-sm flex flex-col gap-1.5 justify-center">
                        <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider">Kelas yang Diampu</span>
                        <div className="text-sm font-extrabold text-indigo-900 flex items-center gap-1.5">
                          <GraduationCap className="w-4 h-4 text-indigo-600" />
                          {visibleKelas[0].namaKelas}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-2">
                        <span className="text-xs font-semibold text-slate-600">Langkah 1: Pilih Kelompok Kelas</span>
                        <select
                          value={selectedKelasFilterKokuri}
                          onChange={(e) => {
                            setSelectedKelasFilterKokuri(e.target.value);
                            setSelectedSiswaIdKokuri(""); // Reset student
                          }}
                          className="text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium focus:outline-indigo-600"
                        >
                          {isAdmin && <option value="">-- Pilih Kelas --</option>}
                          {visibleKelas.map((k, idx) => (
                            <option key={k.id || `k-opt8-${idx}`} value={k.id}>{k.namaKelas}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-2">
                      <span className="text-xs font-semibold text-slate-600">Langkah 2: Pilih Nama Siswa</span>
                      <select
                        value={selectedSiswaIdKokuri}
                        onChange={(e) => setSelectedSiswaIdKokuri(e.target.value)}
                        className="text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium focus:outline-indigo-600"
                        disabled={!selectedKelasFilterKokuri}
                      >
                        <option value="">-- Pilih Siswa --</option>
                        {visibleSiswa.filter(s => s.idKelas === selectedKelasFilterKokuri).map((s, idx) => (
                          <option key={s.id || `s-opt-k-${idx}`} value={s.id}>{s.namaSiswa}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {selectedSiswaIdKokuri ? (
                    <div className="space-y-4">
                      {(() => {
                        const s = visibleSiswa.find(siswa => siswa.id === selectedSiswaIdKokuri);
                        if (!s) return null;
                        const classSubs = visibleSubs.filter(sub => sub.idKelas === selectedKelasFilterKokuri);
                        return (
                          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-6 font-sans">
                            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                              <div>
                                <h4 className="text-lg font-bold text-indigo-950 font-display">{s.namaSiswa}</h4>
                                <span className="text-xs text-slate-400 block uppercase font-bold tracking-widest text-emerald-600">Capaian Projek Profil (P5)</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setShowKokuriRubrikRef(!showKokuriRubrikRef)}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 border transition-all cursor-pointer ${
                                    showKokuriRubrikRef 
                                      ? "bg-emerald-50 border-emerald-200 text-[#086B00] hover:bg-emerald-100/70"
                                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                                  }`}
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                  {showKokuriRubrikRef ? "Sembunyikan Acuan" : "Tampilkan Acuan"}
                                </button>
                                <span className="text-xs font-semibold text-slate-450 hidden sm:inline ml-2">Projek Kelas</span>
                              </div>
                            </div>

                            {classSubs.length > 0 ? (
                              <div className="space-y-8">
                                {classSubs.map((sub, subIdx) => {
                                  const assessment = state.nilaiKokurikuler.find(n => n.idSiswa === s.id && n.idSubdimensi === sub.id);
                                  const currentGrade = assessment?.nilai || "";
                                  const currentDesc = assessment?.deskripsi || "";
                                  const isGenerating = generatingAiItem === sub.id;
                                  
                                  return (
                                    <div key={sub.id || `sub-card-${subIdx}`} className="space-y-3 pb-8 border-b border-slate-50 last:border-0 last:pb-0">
                                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                                        <div className="flex-1">
                                          <div className="flex items-center gap-2 mb-1.5">
                                            <span className="bg-emerald-100 text-emerald-700 text-xs font-bold px-2 py-0.5 rounded uppercase font-sans">SUB-{subIdx + 1}</span>
                                          </div>
                                          <p className="text-base font-bold text-slate-800 leading-relaxed">{sub.namaSubdimensi}</p>
                                        </div>

                                        <div className="flex-shrink-0 font-sans">
                                          <div className="bg-slate-50 p-1.5 rounded-xl border border-slate-200 inline-flex gap-1">
                                            {state.labelP5.map((lbl) => (
                                              <button
                                                key={lbl.id}
                                                type="button"
                                                onClick={() => handleSetGradeKokuri(s.id, sub.id, currentGrade === lbl.namaLabel ? "" : lbl.namaLabel)}
                                                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all transform hover:scale-105 cursor-pointer ${
                                                  currentGrade === lbl.namaLabel 
                                                    ? "bg-[#086B00] text-white shadow-md" 
                                                    : "text-slate-500 hover:text-slate-800 hover:bg-white"
                                                }`}
                                              >
                                                {lbl.namaLabel}
                                              </button>
                                            ))}
                                          </div>
                                        </div>
                                      </div>

                                      {/* REFERENCE/RUBRIC ACUAN FROM MASTER DATA */}
                                      {showKokuriRubrikRef && (
                                        <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-100/90 space-y-3 font-sans">
                                          <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-850 uppercase tracking-widest pl-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#086B00] animate-pulse"></span>
                                            <span>Acuan Rubrik Penilaian Subdimensi P5 (Rujukan Guru)</span>
                                          </div>
                                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                            {state.labelP5.map((label) => {
                                              const colors = [
                                                { bg: "bg-emerald-500", text: "text-emerald-700", border: "border-emerald-100", light: "bg-emerald-50/45" },
                                                { bg: "bg-sky-500", text: "text-sky-700", border: "border-sky-100", light: "bg-sky-50/45" },
                                                { bg: "bg-indigo-500", text: "text-indigo-700", border: "border-indigo-100", light: "bg-indigo-50/45" },
                                                { bg: "bg-amber-500", text: "text-amber-700", border: "border-amber-100", light: "bg-amber-50/45" },
                                                { bg: "bg-rose-500", text: "text-rose-700", border: "border-rose-100", light: "bg-rose-50/45" },
                                              ];
                                              const rawIdx = ((Number(label.order) || 1) - 1) % colors.length;
                                              const color = colors[rawIdx < 0 ? rawIdx + colors.length : rawIdx] || colors[0];
                                              const desc = sub.capaian?.[label.id] || (label.namaLabel === "Berkembang" ? sub.descBerkembang : label.namaLabel === "Cakap" ? sub.descCakap : label.namaLabel === "Mahir" ? sub.descMahir : "");

                                              return (
                                                <div key={label.id} className={`${color.light} p-3 rounded-lg border ${color.border} flex flex-col justify-start gap-1.5 transition-all hover:bg-white shadow-sm`}>
                                                  <span className={`block text-[11px] font-black ${color.text} uppercase tracking-wider`}>{label.namaLabel}</span>
                                                  <p className="text-xs text-slate-700 leading-relaxed italic pr-1">{desc || "Deskripsi indikator tidak diatur."}</p>
                                                </div>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      )}

                                      <div className="relative group quill-editor-wrapper">
                                        <div className="bg-white rounded-xl overflow-hidden border border-slate-200 focus-within:ring-2 focus-within:ring-emerald-600 transition-all">
                                          <ReactQuill
                                            key={`quill-kokuri-${s.id}-${sub.id}`}
                                            theme="snow"
                                            value={currentDesc}
                                            onChange={(val, _delta, source) => {
                                              if (source === "user") {
                                                handleUpdateDescriptionKokuri(s.id, sub.id, val);
                                              }
                                            }}
                                            modules={quillModules}
                                            formats={quillFormats}
                                            placeholder={`Tuliskan narasi perkembangan untuk subdimensi Projek ini...`}
                                            className="bg-white min-h-[150px]"
                                          />
                                        </div>
                                        <button
                                          onClick={() => composeAiItemText(s.id, sub.id, "kokuri")}
                                          disabled={!currentGrade || isGenerating}
                                          title="Tulis deskripsi dengan AI"
                                          className="absolute right-2 top-2 p-2 rounded-lg bg-emerald-50 text-[#086B00] hover:bg-[#086B00] hover:text-white transition-all disabled:opacity-30 disabled:cursor-not-allowed shadow-sm border border-emerald-100 z-10"
                                        >
                                          {isGenerating ? (
                                            <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                                          ) : (
                                            <Sparkles className="w-3.5 h-3.5" />
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                <Search className="w-8 h-8 mx-auto mb-2 opacity-20" />
                                <p className="text-sm font-medium">Belum ada subdimensi P5 terdaftar untuk kelas ini.</p>
                                <p className="text-xs">Atur di tab Kokurikuler (P5) Manajemen.</p>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="bg-white p-12 rounded-2xl border border-dashed border-slate-200 text-center space-y-3">
                      <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto text-slate-300">
                        <Award className="w-8 h-8" />
                      </div>
                      <div className="max-w-xs mx-auto">
                        <h4 className="font-bold text-slate-700">Pilih Siswa Terlebih Dahulu</h4>
                        <p className="text-xs text-slate-400 leading-relaxed">Silakan pilih kelompok kelas dan nama siswa untuk mulai memberikan penilaian Projek P5.</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CORE INPUT PANEL: 3. CATATAN ANAK DENGAN AI CO-WRITER */}
              {nilaiSubTab === "catatan" && (
                <div className="space-y-6">
                  <div className="bg-indigo-50/40 border border-indigo-100 rounded-xl p-4 flex flex-col md:flex-row gap-4 items-start font-sans">
                    <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center text-lg flex-shrink-0">
                      💡
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-850 text-sm font-display">Asisten AI Guru PAUD Terintegrasi</h4>
                      <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                        Menyusun laporan deskripsi kualitatif raport PAUD membutuhkan dedikasi luar biasa. Sekarang Anda dapat mengetik instruksi pendek atau membiarkan **AI Asisten** kami membaca capaian nilai (Berkembang, Cakap, Mahir) anak dan menerjemahkannya menjadi 2 paragraf narasi lengkap yang bersahabat dan positif bagi orang tua secara instan!
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {!isAdmin && visibleKelas.length === 0 ? (
                      <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 shadow-sm flex items-center gap-2 text-amber-800 text-xs font-semibold">
                        <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0" />
                        <span>Akun Anda belum ditautkan ke kelas manapun. Hubungi Admin di Data Kelas.</span>
                      </div>
                    ) : !isAdmin && visibleKelas.length === 1 ? (
                      <div className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-100 shadow-sm flex flex-col gap-1.5 justify-center">
                        <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider">Kelas yang Diampu</span>
                        <div className="text-sm font-extrabold text-indigo-900 flex items-center gap-1.5">
                          <GraduationCap className="w-4 h-4 text-indigo-600" />
                          {visibleKelas[0].namaKelas}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-2">
                        <span className="text-xs font-semibold text-slate-600">Langkah 1: Pilih Kelompok Kelas</span>
                        <select
                          value={selectedKelasFilter}
                          onChange={(e) => {
                            setSelectedKelasFilter(e.target.value);
                            setSelectedSiswaIdCatatan(""); // Reset student
                          }}
                          className="text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium focus:outline-indigo-600"
                        >
                          {isAdmin && <option value="">-- Pilih Kelas --</option>}
                          {visibleKelas.map((k, idx) => (
                            <option key={k.id || `k-opt9-${idx}`} value={k.id}>{k.namaKelas}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-2">
                      <span className="text-xs font-semibold text-slate-600">Langkah 2: Pilih Nama Siswa</span>
                      <select
                        value={selectedSiswaIdCatatan}
                        onChange={(e) => setSelectedSiswaIdCatatan(e.target.value)}
                        className="text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium focus:outline-indigo-600"
                        disabled={!selectedKelasFilter}
                      >
                        <option value="">-- Pilih Siswa --</option>
                        {visibleSiswa.filter(s => s.idKelas === selectedKelasFilter).map((s, idx) => (
                          <option key={s.id || `s-opt-c-${idx}`} value={s.id}>{s.namaSiswa}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* ACTIVE STUDENT EVAL LIST */}
                  {selectedSiswaIdCatatan ? (
                    <div className="space-y-4">
                      {(() => {
                        const s = visibleSiswa.find(siswa => siswa.id === selectedSiswaIdCatatan);
                        if (!s) return null;
                        const noteText = state.catatanAnak.find(c => c.idSiswa === s.id)?.catatan || "";
                        const matchesGenerating = generatingAi === s.id;
                        return (
                          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-6 font-sans">
                            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                              <div>
                                <h4 className="text-lg font-bold text-indigo-950 font-display">{s.namaSiswa}</h4>
                                <span className="text-[10px] text-slate-400 block mt-0.5 uppercase tracking-widest font-bold">Narasi Laporan Kualitatif</span>
                              </div>
                            </div>

                            <div className="space-y-3">
                              <div className="flex justify-between items-center">
                                <label className="block text-xs font-bold text-slate-600">Narasi Perkembangan Ananda</label>
                                <span className="text-[10px] text-slate-400 font-mono italic">Ketik manual atau biarkan AI membantu menyusun narasi</span>
                              </div>
                              <div className="quill-editor-wrapper">
                                <div className="bg-white rounded-xl overflow-hidden border border-slate-200 focus-within:ring-2 focus-within:ring-emerald-600 transition-all">
                                  <ReactQuill
                                    key={`quill-catatan-${s.id}`}
                                    theme="snow"
                                    value={noteText}
                                    onChange={(val, _delta, source) => {
                                      if (source === "user") {
                                        handleSaveCatatan(s.id, val);
                                      }
                                    }}
                                    modules={quillModules}
                                    formats={quillFormats}
                                    placeholder="Ketik deskripsi perkembangan ananda di sini secara bebas..."
                                    className="bg-white min-h-[300px]"
                                  />
                                </div>
                              </div>
                            </div>

                            {/* AI ACTION PANEL FOR THIS STUDENT */}
                            <div className="p-5 bg-gradient-to-br from-emerald-50 to-white border border-emerald-100 rounded-2xl space-y-4 shadow-sm">
                              <div className="flex items-center gap-2">
                                <div className="p-1.5 bg-emerald-600 rounded-lg text-white">
                                  <Sparkles className="w-4 h-4" />
                                </div>
                                <div>
                                  <span className="text-xs font-bold text-slate-800 tracking-tight">Generate Narasi Raport dengan AI</span>
                                  <p className="text-[10px] text-slate-500">AI akan merangkum semua nilai TP dan P5 menjadi paragraf yang rapi.</p>
                                </div>
                              </div>
                              
                              <div className="space-y-2">
                                <span className="text-[10px] font-bold text-gray-500 tracking-wider block uppercase">Petunjuk Tambahan (Opsional)</span>
                                <input
                                  type="text"
                                  placeholder="Contoh: Tekankan pada perkembangan sosialnya yang luar biasa..."
                                  value={aiPromptCustom}
                                  onChange={(e) => setAiPromptCustom(e.target.value)}
                                  className="w-full bg-white text-xs border border-slate-200 px-4 py-2.5 rounded-xl focus:outline-emerald-600 placeholder:text-neutral-300 font-medium"
                                />
                              </div>

                              <button
                                type="button"
                                disabled={matchesGenerating}
                                onClick={() => composeAiText(s.id)}
                                className="w-full bg-emerald-600 hover:bg-slate-900 text-white py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-emerald-100 transition-all font-display active:scale-95 disabled:opacity-50"
                              >
                                {matchesGenerating ? (
                                  <>
                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                    Memproses Narasi...
                                  </>
                                ) : (
                                  <>
                                    <Zap className="w-4 h-4 text-emerald-300 fill-emerald-300" />
                                    Susun Otomatis dengan AI Assistant
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="bg-white p-12 rounded-2xl border border-dashed border-slate-200 text-center space-y-3">
                      <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto text-slate-300">
                        <BookOpen className="w-8 h-8" />
                      </div>
                      <div className="max-w-xs mx-auto">
                        <h4 className="font-bold text-slate-700">Pilih Siswa Terlebih Dahulu</h4>
                        <p className="text-xs text-slate-400 leading-relaxed">Silakan pilih kelompok kelas dan nama siswa untuk mulai menyusun narasi raport.</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CORE INPUT PANEL: 4. KEHADIRAN (ATTENDANCE) */}
              {nilaiSubTab === "kehadiran" && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-slate-800 text-base font-display">4. Lembar Pencatatan Kehadiran (Absensi)</h3>
                      <p className="text-xs text-neutral-400 font-sans">Isi jumlah hari ketidakhadiran murid dalam satu semester (Sakit, Ijin, Tanpa Keterangan).</p>
                    </div>

                    {!isAdmin && visibleKelas.length === 0 ? (
                      <div className="bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg text-amber-800 font-semibold text-xs flex items-center gap-1.5 shadow-sm">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                        Akun Anda belum ditautkan ke kelas manapun
                      </div>
                    ) : !isAdmin && visibleKelas.length === 1 ? (
                      <div className="bg-indigo-50 border border-indigo-150 px-3 py-2 rounded-lg text-indigo-700 font-semibold flex items-center gap-1.5 shadow-sm">
                        <GraduationCap className="w-3.5 h-3.5" />
                        Kelas Anda: {visibleKelas[0].namaKelas}
                      </div>
                    ) : (
                      <div className="bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-600 whitespace-nowrap">Pilih Kelas:</span>
                        <select
                          value={selectedKelasFilterKehadiran}
                          onChange={(e) => {
                            setSelectedKelasFilterKehadiran(e.target.value);
                          }}
                          className="text-xs border border-slate-250 px-2 py-1.5 rounded-lg bg-white font-medium focus:outline-indigo-600 cursor-pointer"
                        >
                          {isAdmin && <option value="">-- Pilih Kelas --</option>}
                          {visibleKelas.map((k, idx) => (
                            <option key={k.id || `k-opt10-${idx}`} value={k.id}>{k.namaKelas}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {selectedKelasFilterKehadiran ? (
                    <div className="space-y-4">
                      {(() => {
                        const classStudents = visibleSiswa.filter(s => s.idKelas === selectedKelasFilterKehadiran);
                        const kObj = visibleKelas.find(k => k.id === selectedKelasFilterKehadiran);

                        if (classStudents.length === 0) {
                          return (
                            <div className="bg-white p-12 rounded-2xl border border-dashed border-slate-200 text-center space-y-3">
                              <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto text-slate-300">
                                <Users className="w-8 h-8 text-slate-300" />
                              </div>
                              <div className="max-w-xs mx-auto">
                                <h4 className="font-bold text-slate-700">Belum Ada Siswa</h4>
                                <p className="text-xs text-slate-400 leading-relaxed">Kelas {kObj?.namaKelas || ""} belum memiliki data siswa. Silakan tambahkan siswa terlebih dahulu di tab Master Data.</p>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden font-sans">
                            {/* Header Panel */}
                            <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <span className="text-[9px] font-bold text-indigo-600 uppercase tracking-widest block font-sans">INPUT REKAP ABSENSI</span>
                                <h4 className="text-sm font-bold text-slate-800">Kelas: {kObj?.namaKelas} (Wali Kelas: {kObj?.waliKelas || "-"})</h4>
                              </div>
                              <div className="text-xs text-slate-400 italic flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-250/65">
                                <ShieldAlert className="w-3.5 h-3.5 text-indigo-500 opacity-80" />
                                <span>Perubahan tersimpan otomatis ke database.</span>
                              </div>
                            </div>

                            {/* Table Headers inside desktop list */}
                            <div className="hidden md:grid grid-cols-12 gap-4 px-6 py-3 bg-slate-50/50 border-b border-slate-100 text-xs font-bold text-slate-500 uppercase tracking-wider text-center">
                              <div className="col-span-1">No</div>
                              <div className="col-span-5 text-left">Nama Siswa</div>
                              <div className="col-span-2 text-center">Sakit (Hari)</div>
                              <div className="col-span-2 text-center">Ijin (Hari)</div>
                              <div className="col-span-2 text-center">Tanpa Keterangan (Hari)</div>
                            </div>

                            {/* Student Row Loop */}
                            <div className="divide-y divide-slate-100">
                              {classStudents.map((s, index) => {
                                const att = state.kehadiran.find(k => k.idSiswa === s.id) || { sakit: 0, ijin: 0, tanpaKet: 0 };
                                const currentSakit = att.sakit || 0;
                                const currentIjin = att.ijin || 0;
                                const currentTanpaKet = att.tanpaKet || 0;

                                return (
                                  <div key={s.id} className="grid grid-cols-12 gap-4 items-center px-6 py-4 hover:bg-slate-50/30 transition-colors">
                                    {/* Number & Name columns */}
                                    <div className="col-span-1 hidden md:flex items-center justify-center font-bold text-xs text-slate-400">
                                      {index + 1}
                                    </div>
                                    <div className="col-span-12 md:col-span-5 flex items-center gap-3">
                                      <div className="md:hidden w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-500">
                                        {index + 1}
                                      </div>
                                      <div>
                                        <h5 className="font-bold text-slate-850 text-sm leading-snug">{s.namaSiswa}</h5>
                                        <span className="text-[10px] text-slate-400 block font-normal">
                                          {s.nisn ? `NISN: ${s.nisn}` : "Tanpa NISN"} • {s.jenisKelamin === "L" ? "Laki-laki" : "Perempuan"}
                                        </span>
                                      </div>
                                    </div>

                                    {/* Input numeric fields on the right, neatly grouped */}
                                    <div className="col-span-12 md:contents grid grid-cols-3 gap-3 mt-2 md:mt-0">
                                      {/* Inputs Column: Sakit */}
                                      <div className="md:col-span-2 flex flex-col items-center justify-center gap-1.5 bg-amber-50/25 md:bg-transparent p-2 md:p-0 rounded-xl border border-amber-100/40 md:border-0">
                                        <span className="md:hidden text-[9px] font-extrabold text-amber-700 uppercase tracking-wider block">Sakit</span>
                                        <input
                                          type="number"
                                          min="0"
                                          value={currentSakit}
                                          onChange={(e) => handleUpdateKehadiran(s.id, "sakit", Math.max(0, Number(e.target.value)))}
                                          className="w-16 h-8 text-center font-bold text-sm border border-slate-250 rounded-lg focus:outline-indigo-600 focus:ring-1 focus:ring-indigo-600 bg-white shadow-sm"
                                        />
                                      </div>

                                      {/* Inputs Column: Ijin */}
                                      <div className="md:col-span-2 flex flex-col items-center justify-center gap-1.5 bg-sky-50/25 md:bg-transparent p-2 md:p-0 rounded-xl border border-sky-100/40 md:border-0">
                                        <span className="md:hidden text-[9px] font-extrabold text-sky-700 uppercase tracking-wider block">Ijin</span>
                                        <input
                                          type="number"
                                          min="0"
                                          value={currentIjin}
                                          onChange={(e) => handleUpdateKehadiran(s.id, "ijin", Math.max(0, Number(e.target.value)))}
                                          className="w-16 h-8 text-center font-bold text-sm border border-slate-250 rounded-lg focus:outline-indigo-600 focus:ring-1 focus:ring-indigo-600 bg-white shadow-sm"
                                        />
                                      </div>

                                      {/* Inputs Column: Tanpa Keterangan */}
                                      <div className="md:col-span-2 flex flex-col items-center justify-center gap-1.5 bg-rose-50/25 md:bg-transparent p-2 md:p-0 rounded-xl border border-rose-100/40 md:border-0">
                                        <span className="md:hidden text-[9px] font-extrabold text-rose-700 uppercase tracking-wider block">Alpa</span>
                                        <input
                                          type="number"
                                          min="0"
                                          value={currentTanpaKet}
                                          onChange={(e) => handleUpdateKehadiran(s.id, "tanpaKet", Math.max(0, Number(e.target.value)))}
                                          className="w-16 h-8 text-center font-bold text-sm border border-slate-250 rounded-lg focus:outline-indigo-600 focus:ring-1 focus:ring-indigo-600 bg-white shadow-sm"
                                        />
                                      </div>
                                    </div>

                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="bg-white p-12 rounded-2xl border border-dashed border-slate-200 text-center space-y-3">
                      <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto text-slate-300">
                        <UserCheck className="w-8 h-8 text-indigo-500/80" />
                      </div>
                      <div className="max-w-xs mx-auto">
                        <h4 className="font-bold text-slate-700">Pilih Kelas Terlebih Dahulu</h4>
                        <p className="text-xs text-slate-400 leading-relaxed">Silakan pilih kelompok kelas di atas untuk mulai mencatat kehadiran seluruh siswa secara terpadu.</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

            </div>
          )}

          {/* TAB G: CETAK & PREVIEW RAPORT */}
          {activeTab === "cetak" && (
            <div className="space-y-6">
              
              {/* FILTERS & METADATA SELECTION PANEL - Hidden during printing */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 no-print animate-fade-in">
                <div>
                  <h3 className="font-bold text-slate-850 text-base">Cetak Dokumen Raport PAUD</h3>
                  <p className="text-xs text-neutral-400">Pilih siswa tujuan demi memuat preview lengkap secara utuh. Cetak langsung ke Printer Anda atau simpan sebagai dokumen digital PDF.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Langkah 1: Pilih Kelompok Kelas</label>
                    <select
                      value={printKelasId}
                      onChange={(e) => {
                        setPrintKelasId(e.target.value);
                        const listSiswa = visibleSiswa.filter(s => s.idKelas === e.target.value);
                        if (listSiswa.length > 0) {
                          setPrintSiswaId(listSiswa[0].id);
                        } else {
                          setPrintSiswaId("");
                        }
                      }}
                      className="w-full text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white"
                    >
                      <option value="">-- Pilih Kelas --</option>
                      {visibleKelas.map((k, idx) => (
                        <option key={k.id || `k-opt11-${idx}`} value={k.id}>{k.namaKelas}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Langkah 2: Pilih Siswa</label>
                    <select
                      value={printSiswaId}
                      onChange={(e) => setPrintSiswaId(e.target.value)}
                      className="w-full text-xs border border-slate-200 px-3 py-2 rounded-lg bg-white"
                      disabled={!printKelasId}
                    >
                      <option value="">-- Hubungkan Siswa --</option>
                      {visibleSiswa.filter(s => s.idKelas === printKelasId).map((s, idx) => (
                        <option key={s.id || `s-opt-${idx}`} value={s.id}>{s.namaSiswa}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {printSiswaId ? (
                  <div className="flex gap-2 justify-end pt-2 border-t border-slate-100">
                    <button
                      onClick={() => window.print()}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow"
                    >
                      <Printer className="w-4 h-4" /> Cetak Raport Anak (Printer / PDF)
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-amber-600 bg-amber-50 p-2.5 rounded-lg border border-amber-100 font-medium">
                    ⓘ Pilih kelas dan identitas nama siswa untuk memunculkan preview lembar raport siap cetak.
                  </div>
                )}
              </div>

              {/* HIGH-FIDELITY PRINT PREVIEW DOCK - Styled with specific A4 letter bounds */}
              {printSiswaId && printSiswa ? (
                (() => {
                  const printCityRaw = (state.dataSekolah?.alamat || "").match(/(Demak|Semarang|Jepara|Kudus|Mijen)/i)?.[0] || "Demak";
                  const printCity = printCityRaw.charAt(0).toUpperCase() + printCityRaw.slice(1);
                  const activeTps = visibleTps.filter(tp => tp.idKelas === printSiswa.idKelas);

                  const renderPageHeader = (pageNo: number) => {
                    return (
                      <div className="w-full text-slate-950 font-sans mb-4 text-[11px] no-print-break keep-together">
                        <div className="text-center font-bold text-sm tracking-wide uppercase mb-3 text-slate-950">
                          LAPORAN HASIL PERKEMBANGAN PESERTA DIDIK
                          <div className="text-xs font-semibold text-slate-800">TAMAN PENITIPAN ANAK (TPA)</div>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-x-8 text-[11px] text-slate-950 leading-relaxed font-semibold">
                          <div>
                            <table className="w-full border-none">
                              <tbody>
                                <tr className="align-top">
                                  <td className="w-24 font-bold shrink-0">Nama Sekolah</td>
                                  <td className="w-4 text-center shrink-0">:</td>
                                  <td className="font-bold uppercase text-slate-900">{state.dataSekolah.namaSekolah || "TPA KUSUMA"}</td>
                                </tr>
                                <tr className="align-top">
                                  <td className="w-24 font-bold shrink-0">Nama Peserta Didik</td>
                                  <td className="w-4 text-center shrink-0">:</td>
                                  <td className="font-black uppercase text-slate-900">{printSiswa.namaSiswa}</td>
                                </tr>
                                <tr className="align-top">
                                  <td className="w-24 font-bold shrink-0">NIK / NISN</td>
                                  <td className="w-4 text-center shrink-0">:</td>
                                  <td className="font-bold font-mono text-slate-900">{printSiswa.nisn || "-"}</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                          <div>
                            <table className="w-full border-none">
                              <tbody>
                                <tr className="align-top">
                                  <td className="w-24 font-bold shrink-0">Kelas</td>
                                  <td className="w-4 text-center shrink-0">:</td>
                                  <td className="font-bold uppercase text-slate-900">{printKelasItem?.namaKelas || "-"}</td>
                                </tr>
                                <tr className="align-top">
                                  <td className="w-24 font-bold shrink-0">Sem / Th. Ajaran</td>
                                  <td className="w-4 text-center shrink-0">:</td>
                                  <td className="font-bold text-slate-900">{state.dataSekolah.semester && state.dataSekolah.thAjaran ? `${state.dataSekolah.semester} / ${state.dataSekolah.thAjaran}` : "I (Ganjil) / 2025/2026"}</td>
                                </tr>
                                <tr className="align-top">
                                  <td className="w-24 font-bold shrink-0">TB / BB</td>
                                  <td className="w-4 text-center shrink-0">:</td>
                                  <td className="font-bold text-slate-900">{printSiswa.tb ? `${printSiswa.tb} cm` : "-"} / {printSiswa.bb ? `${printSiswa.bb} kg` : "-"}</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        </div>
                        
                        <div className="border-b-[2.5px] border-slate-900 mt-2 mb-3 w-full"></div>
                      </div>
                    );
                  };

                  return (
                    <div className="space-y-12 no-print-gap print:space-y-0 text-slate-950 font-arial">
                      
                      {/* PAGE 1: COVER PAGE */}
                      <div className="print-page-break bg-white border border-slate-200 rounded-2xl shadow-lg p-12 max-w-3xl mx-auto flex flex-col items-center min-h-[960px] print:min-h-0 print:h-[257mm] print:w-full print:max-w-none print:border-none print:shadow-none print:p-0 print:m-0 animate-fade-in font-sans relative">
                        {/* Outer Frame with Rounded Corners - as seen in reference */}
                        <div className="absolute inset-8 border-[1px] border-slate-800 rounded-3xl pointer-events-none p-1 print:inset-0 print:border-slate-900 print:border-[2.5px] print:rounded-[40px]"></div>

                        <div className="flex-1 w-full flex flex-col justify-between items-center py-12 print:py-6">
                          {/* Top Header Logo Section */}
                          <div className="z-10 flex flex-col items-center justify-center mb-4">
                            {state.dataSekolah.logo ? (
                              <div className="w-40 h-40 relative flex items-center justify-center">
                                <img src={state.dataSekolah.logo} alt="Logo" className="max-w-full max-h-full object-contain" />
                              </div>
                            ) : (
                              <div className="flex flex-col items-center justify-center select-none">
                                {/* Recreation of the logo from reference image */}
                                <svg width="140" height="140" viewBox="0 0 220 220" className="mx-auto drop-shadow-sm">
                                  {/* Petals */}
                                  <path d="M 110 70 A 30 30 0 0 1 110 10 A 30 30 0 0 1 110 70" fill="#A3E635" stroke="#1E293B" strokeWidth="4" transform="rotate(0 110 110)" />
                                  <path d="M 110 70 A 30 30 0 0 1 110 10 A 30 30 0 0 1 110 70" fill="#A3E635" stroke="#1E293B" strokeWidth="4" transform="rotate(72 110 110)" />
                                  <path d="M 110 70 A 30 30 0 0 1 110 10 A 30 30 0 0 1 110 70" fill="#A3E635" stroke="#1E293B" strokeWidth="4" transform="rotate(144 110 110)" />
                                  <path d="M 110 70 A 30 30 0 0 1 110 10 A 30 30 0 0 1 110 70" fill="#A3E635" stroke="#1E293B" strokeWidth="4" transform="rotate(216 110 110)" />
                                  <path d="M 110 70 A 30 30 0 0 1 110 10 A 30 30 0 0 1 110 70" fill="#A3E635" stroke="#1E293B" strokeWidth="4" transform="rotate(288 110 110)" />
                                  
                                  {/* Inner Circle Border */}
                                  <circle cx="110" cy="110" r="95" fill="none" stroke="#60A5FA" strokeWidth="15" />
                                  
                                  {/* Yellow Face */}
                                  <circle cx="110" cy="110" r="45" fill="#FACC15" stroke="#1E293B" strokeWidth="4" />
                                  <circle cx="95" cy="100" r="4" fill="#1E293B" />
                                  <circle cx="125" cy="100" r="4" fill="#1E293B" />
                                  <path d="M 90 120 Q 110 145 130 120" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" fill="none" />
                                  
                                  {/* Curved Texts */}
                                  <defs>
                                    <path id="topCurve" d="M 40 110 A 70 70 0 0 1 180 110" />
                                    <path id="bottomCurve" d="M 180 125 A 70 70 0 0 1 40 125" />
                                  </defs>
                                  <text className="font-sans text-[11px] font-black uppercase tracking-widest fill-[#1E293B]">
                                    <textPath href="#topCurve" startOffset="50%" textAnchor="middle">PENDIDIKAN ANAK USIA DINI</textPath>
                                  </text>
                                  <text className="font-sans text-[18px] font-black uppercase tracking-[0.3em] fill-[#1E293B]">
                                    <textPath href="#bottomCurve" startOffset="50%" textAnchor="middle">KUSUMA</textPath>
                                  </text>
                                </svg>
                                <div className="text-[10px] uppercase font-black text-slate-800 tracking-wider mt-1 font-sans">
                                  MEDIA MANDIRI ANAK BERPRESTASI
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Main Titles */}
                          <div className="z-10 space-y-2 text-center mt-4 mb-6 print:mt-2 print:mb-4">
                            <h1 className="text-[32px] font-black text-[#1E293B] uppercase tracking-wider leading-none font-sans">
                              LAPORAN HASIL
                            </h1>
                            <div className="space-y-1">
                              <h2 className="text-[18px] font-extrabold text-[#1E293B] uppercase tracking-wide px-8 leading-tight font-sans">
                                CAPAIAN PERKEMBANGAN PESERTA DIDIK
                              </h2>
                              <h2 className="text-[18px] font-extrabold text-[#1E293B] uppercase tracking-wide px-8 leading-tight font-sans">
                                TAMAN PENITIPAN ANAK (TPA)
                              </h2>
                            </div>
                          </div>

                          {/* Student Info Box */}
                          <div className="z-10 w-full max-w-[500px] flex flex-col items-center space-y-6 print:space-y-4 my-4 print:my-2">
                            <div className="space-y-2 w-full text-center">
                              <span className="text-[13px] font-bold text-slate-500 tracking-[0.1em] uppercase block">NAMA PESERTA DIDIK</span>
                              <div className="border-[1.5px] border-slate-900 rounded-2xl py-4 px-6 bg-white shadow-sm w-full">
                                <h3 className="text-[22px] font-black text-slate-950 tracking-wide uppercase leading-tight font-sans">
                                  {printSiswa.namaSiswa}
                                </h3>
                              </div>
                            </div>

                            <div className="space-y-1 text-center">
                              <span className="text-[13px] font-bold text-slate-500 tracking-[0.1em] uppercase block">NISN</span>
                              <h4 className="text-[26px] font-black text-slate-900 tracking-[0.15em] font-sans">
                                {printSiswa.nisn || "----------"}
                              </h4>
                            </div>
                          </div>

                          {/* Bottom Footer Section */}
                          <div className="z-10 w-full max-w-[550px] mt-6 print:mt-3 text-center">
                            <div className="w-full border-t border-slate-400 mb-6 print:mb-3 opacity-50"></div>
                            
                            <h3 className="text-[18px] font-black text-slate-900 uppercase tracking-widest font-sans mb-1">
                              {state.dataSekolah.namaSekolah || "KB KUSUMA"}
                            </h3>
                            <h4 className="text-[16px] font-bold text-slate-900 uppercase tracking-widest font-sans mb-3">
                              NPSN: {state.dataSekolah.npsn || "69835194"}
                            </h4>
                            <div className="text-[12px] font-bold text-slate-700 uppercase tracking-wide leading-relaxed font-sans max-w-[450px] mx-auto">
                              {state.dataSekolah.alamat ? (
                                state.dataSekolah.alamat.split('\n').map((line, i) => (
                                  <p key={i}>{line}</p>
                                ))
                              ) : (
                                <>
                                  <p>MIJEN RT. 01 RW. 01, DESA MIJEN, KEC. MIJEN</p>
                                  <p>KAB. DEMAK, JAWA TENGAH 59584</p>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* PAGE 2: BIODATA PAGE (KETERANGAN DIRI) */}
                      <div className="print-page-break bg-white border border-slate-200 rounded-2xl shadow-lg p-12 max-w-3xl mx-auto flex flex-col justify-between min-h-[960px] print:min-h-0 print:h-[257mm] print:w-full print:max-w-none print:border-none print:shadow-none print:p-0 print:m-0 animate-fade-in font-sans relative">
                        {/* Outer Border */}
                        <div className="absolute inset-4 border border-slate-200 rounded-xl pointer-events-none p-1 print:inset-6"></div>

                        <div className="z-10 space-y-6">
                          <div className="text-center space-y-2 pb-2 border-b border-slate-100">
                            <h2 className="text-md font-black text-slate-950 uppercase tracking-widest block font-sans underline decoration-[#075985] decoration-[3px] underline-offset-8">
                              KETERANGAN DIRI ANAK DIDIK
                            </h2>
                          </div>

                          {/* Data Table */}
                          <div className="overflow-hidden">
                            <table className="w-full text-xs font-semibold text-slate-900 leading-normal border-none">
                              <tbody>
                                <tr>
                                  <td className="py-2.5 w-6 text-slate-400 font-bold">1.</td>
                                  <td className="py-2.5 w-48 text-slate-700 font-bold">Nama Lengkap</td>
                                  <td className="py-2.5 w-4 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 font-bold text-slate-950 uppercase">{printSiswa.namaSiswa}</td>
                                </tr>
                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">2.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">NISN</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 font-bold text-slate-950 font-mono">{printSiswa.nisn || "-"}</td>
                                </tr>
                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">3.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">Tempat, Tanggal Lahir</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 text-slate-950 font-bold">
                                    <span className="uppercase">{printSiswa.tempatLahir || "-"}</span>, <span className="capitalize">{formatIndonesianDate(printSiswa.tglLahir) || "-"}</span>
                                  </td>
                                </tr>
                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">4.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">Jenis Kelamin</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 text-slate-950 font-bold uppercase">{printSiswa.jenisKelamin || "-"}</td>
                                </tr>
                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">5.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">Agama</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 text-slate-950 font-bold uppercase">{printSiswa.agama || "-"}</td>
                                </tr>
                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">6.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">Anak Ke-</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 text-slate-950 font-bold">{printSiswa.anakKe || "-"}</td>
                                </tr>

                                <tr>
                                  <td colSpan={4} className="py-4 font-bold uppercase text-[11px] tracking-widest text-[#0D8276]">
                                    ORANG TUA / WALI
                                  </td>
                                </tr>

                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">7.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">Nama Ayah</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 text-slate-950 font-bold uppercase">{printSiswa.namaAyah || "-"}</td>
                                </tr>
                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">8.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">Pekerjaan Ayah</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 text-slate-950 font-bold uppercase">{printSiswa.pekerjaanAyah || "-"}</td>
                                </tr>
                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">9.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">Nama Ibu</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 text-slate-950 font-bold uppercase">{printSiswa.namaIbu || "-"}</td>
                                </tr>
                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">10.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">Pekerjaan Ibu</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 text-slate-950 font-bold uppercase">{printSiswa.pekerjaanIbu || "-"}</td>
                                </tr>
                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">11.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">No. Telepon / HP</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 font-bold text-slate-950 font-mono">{printSiswa.noHp || "-"}</td>
                                </tr>
                                <tr>
                                  <td className="py-2.5 text-slate-400 font-bold">12.</td>
                                  <td className="py-2.5 text-slate-700 font-bold">Alamat Lengkap</td>
                                  <td className="py-2.5 text-slate-400 font-medium">:</td>
                                  <td className="py-2.5 text-slate-950 font-bold leading-normal uppercase">{printSiswa.alamat || "-"}</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          {/* Sign Block & Picture Placement Area - Positioned closely inside the flow */}
                          <div className="z-10 mt-10 flex justify-between items-start px-2 mt-auto">
                            {/* Photo Placeholder */}
                            <div className="w-[100px] h-[140px] border-2 border-dashed border-slate-400 bg-white flex flex-col items-center justify-center text-slate-400 select-none">
                              <span className="text-[11px] font-medium text-slate-400 mb-1">Tempel Foto</span>
                              <span className="text-xs font-bold text-slate-500">3 &times; 4</span>
                            </div>

                            {/* Signature stamp mock */}
                            <div className="text-center flex flex-col items-center justify-between h-[140px] w-64 pr-2">
                              <div className="space-y-1">
                                <p className="text-xs text-slate-900 font-medium font-sans">
                                  {printCity}, {formatIndonesianDate(state.dataSekolah.tglRaport)}
                                </p>
                                <p className="text-xs font-bold text-slate-900 font-sans">
                                  Kepala Sekolah
                                </p>
                              </div>
                              <div className="w-full">
                                <strong className="text-xs font-black text-slate-950 underline decoration-slate-900 underline-offset-4 block leading-none pb-1 font-sans">
                                  {(state.dataSekolah.kepalaSekolah || "POPPY RISCA DEWANTI, S.T.P.").replace(/S\.SOS/g, "S.Sos").replace(/S\.SOS\./g, "S.Sos.")}
                                </strong>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                           {/* CONSOLIDATED LEARNING REPORTS PAGE */}
                      <div className="bg-white border border-slate-200 rounded-2xl shadow-lg p-8 max-w-3xl mx-auto block min-h-[960px] print:min-h-0 print:h-auto print:w-full print:max-w-none print:border-none print:shadow-none print:p-0 print:m-0 animate-fade-in relative text-slate-950 print-arial-large">
                        <div className="z-10 space-y-6 block">
                          <div className="space-y-6">
                            {renderPageHeader(3)}

                            {/* I. CAPAIAN PEMBELAJARAN */}
                            <div className="space-y-6">
                              <h3 className="text-xs font-black text-slate-950 uppercase tracking-widest pl-1 mb-2">
                                I. CAPAIAN PEMBELAJARAN
                              </h3>

                              {state.kategoriIntrakurikuler.map((kat, katIdx) => {
                                const catTps = activeTps.filter(tp => tp.idKategori === kat.id);
                                const catAssessment = state.nilaiIntrakurikuler.find(n => n.idSiswa === printSiswa.id && n.idTp === kat.id);
                                const categoryDescription = catAssessment?.deskripsi || "";

                                return (
                                  <div key={kat.id} className="pt-2">
                                    <div className="flex items-center gap-2">
                                      <span className="inline-block w-[6px] h-[18px] bg-slate-950"></span>
                                      <h4 className="text-xs font-black text-slate-950 uppercase tracking-wide leading-tight">
                                        {kat.namaKategori}
                                      </h4>
                                    </div>

                                    {/* TP Table */}
                                    <div className="mt-3 overflow-hidden border border-slate-950 rounded-lg shadow-sm bg-white">
                                      <table className="w-full text-left text-[12px] border-collapse leading-normal font-sans">
                                      <thead>
                                        <tr className="bg-slate-50 text-slate-950 font-black uppercase border-b border-slate-950 text-[11px] tracking-wide">
                                          <th className="px-3.5 py-3 border-r border-slate-950 text-center w-[45%]">TUJUAN PEMBELAJARAN</th>
                                          <th className="px-3.5 py-3 border-r border-slate-950 text-center w-[35%]">AKTIVITAS</th>
                                          <th className="px-3.5 py-3 text-center w-[20%]">DIMENSI KEMANDIRIAN</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-400 bg-white">
                                        {catTps.length > 0 ? (
                                          catTps.map((tp) => {
                                            const assessment = state.nilaiIntrakurikuler.find(n => n.idSiswa === printSiswa.id && n.idTp === tp.id);
                                            const score = assessment?.nilai || "Cakap";

                                            let ratingStyle = "bg-[#FFF5D5] text-[#A66908] border-[#A66908]";
                                            if (score.toLowerCase().includes("cakap")) {
                                              ratingStyle = "bg-[#E5F2FF] text-[#1B66C9] border-[#1B66C9]";
                                            } else if (score.toLowerCase().includes("mahir")) {
                                              ratingStyle = "bg-[#E2F7DF] text-[#1D741B] border-[#1D741B]";
                                            }

                                            return (
                                              <tr key={tp.id} className="align-top">
                                                <td className="px-3.5 py-3 border-r border-slate-950 font-semibold text-slate-950 leading-relaxed text-left text-[12px]">
                                                  {tp.deskripsi}
                                                </td>
                                                <td className="px-3.5 py-3 border-r border-slate-950 font-semibold text-slate-700 italic leading-relaxed text-left text-[12px]">
                                                  {tp.aktivitasMetode || "—"}
                                                </td>
                                                <td className="px-3.5 py-3 text-center">
                                                  <span className={`inline-block px-3.5 py-1 rounded-full border-[1.5px] text-[10px] font-black uppercase text-center tracking-wider min-w-[70px] ${ratingStyle}`}>
                                                    {score}
                                                  </span>
                                                </td>
                                              </tr>
                                            );
                                          })
                                        ) : (
                                          <tr>
                                            <td colSpan={3} className="px-4 py-8 text-center text-slate-400 font-bold italic">
                                              Belum ada indikator yang diinput.
                                            </td>
                                          </tr>
                                        )}
                                      </tbody>
                                    </table>
                                  </div>

                                  {/* Narrative Description */}
                                    <div className="space-y-2 keep-together pt-4">
                                      <div className="flex items-center gap-2 text-slate-950 font-black text-xs uppercase tracking-wide">
                                        <span className="w-2.5 h-2.5 rounded-full bg-slate-500"></span>
                                        DESKRIPSI CAPAIAN
                                      </div>
                                      <div 
                                        className="border border-slate-950 rounded-xl p-5 bg-slate-50/50 min-h-[140px] text-[12px] font-bold text-slate-900 leading-relaxed text-justify shadow-inner narrative-box rich-text-print"
                                        dangerouslySetInnerHTML={{ __html: categoryDescription || `Pada aspek ${kat.namaKategori}, Ananda ${printSiswa.namaSiswa} telah menunjukkan penguasaan yang sangat baik.` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                            
                          {/* II. KOKURIKULER */}
                          <div className="space-y-3 pt-6">
                            <h3 className="text-xs font-black uppercase text-slate-950 tracking-wider pl-1 font-sans">
                              II. KOKURIKULER
                            </h3>

                            <div className="overflow-hidden border border-slate-950 rounded-lg shadow-sm bg-white">
                              <table className="w-full text-left text-[12px] border-collapse leading-normal bg-white font-sans">
                                <thead>
                                  <tr className="bg-slate-50 text-slate-950 font-black uppercase border-b border-slate-950 text-[11px] tracking-wide">
                                    <th className="px-3.5 py-3 w-48 border-r border-slate-950 uppercase text-center">DIMENSI</th>
                                    <th className="px-3.5 py-3 uppercase text-center">DESKRIPSI CAPAIAN</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-400 text-slate-900 font-bold bg-white">
                                    {visibleSubs.filter(sub => sub.idKelas === printSiswa.idKelas).length > 0 ? (
                                      visibleSubs
                                        .filter(sub => sub.idKelas === printSiswa.idKelas)
                                        .map((sub) => {
                                          const assessment = state.nilaiKokurikuler.find(n => n.idSiswa === printSiswa.id && n.idSubdimensi === sub.id);
                                          const score = assessment?.nilai || "Cakap";
                                          const deskripsiAss = assessment?.deskripsi || "";

                                          let badgeStyle = "bg-[#FFF5D5] text-[#A66908] border-[#A66908]";
                                          if (score.toLowerCase().includes("cakap")) {
                                            badgeStyle = "bg-[#E5F2FF] text-[#1B66C9] border-[#1B66C9]";
                                          } else if (score.toLowerCase().includes("mahir")) {
                                            badgeStyle = "bg-[#E2F7DF] text-[#1D741B] border-[#1D741B]";
                                          }

                                          return (
                                            <tr key={sub.id} className="align-top">
                                              <td className="px-4 py-4 border-r border-slate-950 font-bold text-slate-955 uppercase leading-relaxed text-[12px]">
                                                {sub.namaSubdimensi.replace(/^Dimensi\s+/i, "")}
                                              </td>
                                              <td className="px-4 py-4 leading-relaxed text-slate-900 font-bold text-justify text-[12px]">
                                                <div className="flex flex-col justify-between min-h-[80px]">
                                                  <div 
                                                    className="text-[12px] leading-relaxed text-slate-900 text-justify font-semibold rich-text-print"
                                                    dangerouslySetInnerHTML={{ __html: deskripsiAss || `Ananda ${printSiswa.namaSiswa} menunjukkan performa keterlibatan yang positif dan berkembang konsisten dalam mewujudkan projek profil pancasila.` }}
                                                  />
                                                  <div className="flex justify-end mt-2">
                                                    <span className={`px-4 py-0.5 rounded-full border-[1.5px] text-[10px] font-black uppercase text-center tracking-wider ${badgeStyle}`}>
                                                      {score}
                                                    </span>
                                                  </div>
                                                </div>
                                              </td>
                                            </tr>
                                          );
                                        })
                                    ) : (
                                      <tr>
                                        <td colSpan={2} className="px-4 py-8 text-center text-slate-400 italic font-bold">
                                          Belum ada dimensi atau nilai projek kokurikuler yang dirangkai untuk kelompok kelas ini.
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            </div>

                            {/* SECTION: CATATAN GURU & KEHADIRAN ABSENSI */}
                            <div className="space-y-6 align-start leading-normal">
                              {/* Catatan Guru */}
                              <div className="space-y-2.5 keep-together">
                                <h3 className="text-xs font-black uppercase text-slate-950 tracking-wider pl-1 font-sans">
                                  III. Catatan Guru Wali Kelas
                                </h3>
                                <div 
                                  className="border border-slate-950 rounded-xl p-5 bg-slate-50/50 min-h-[140px] text-[12px] font-bold text-slate-900 leading-relaxed text-justify shadow-inner narrative-box rich-text-print"
                                  dangerouslySetInnerHTML={{ __html: printCatatanSiswa }}
                                />
                              </div>

                              {/* Kehadiran Absensi */}
                              <div className="space-y-2.5 w-1/2">
                                <h3 className="text-xs font-black uppercase text-slate-950 tracking-wider pl-1 font-sans">
                                  IV. Kehadiran
                                </h3>
                                
                                <div className="overflow-hidden border border-slate-950 rounded-lg shadow-sm">
                                  <table className="w-full text-left text-[12px] border-collapse font-sans bg-white">
                                    <thead>
                                      <tr className="bg-slate-50 text-slate-950 font-black border-b border-slate-950 text-[11px] tracking-wider uppercase">
                                        <th className="px-3.5 py-2.5 border-r border-slate-950 uppercase text-center">Keterangan</th>
                                        <th className="px-3.5 py-2.5 text-center w-24 uppercase font-bold">Jumlah</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-400 text-slate-900 font-bold bg-white">
                                      <tr>
                                        <td className="px-3.5 py-2.5 text-slate-700 border-r border-slate-950 uppercase font-semibold">Sakit</td>
                                        <td className="px-3.5 py-2.5 text-center text-slate-950 font-black">{printAbsensi.sakit} Hari</td>
                                      </tr>
                                      <tr>
                                        <td className="px-3.5 py-2.5 text-slate-700 border-r border-slate-950 uppercase font-semibold">Izin</td>
                                        <td className="px-3.5 py-2.5 text-center text-slate-950 font-black">{printAbsensi.ijin} Hari</td>
                                      </tr>
                                      <tr>
                                        <td className="px-3.5 py-2.5 text-slate-750 border-r border-slate-950 uppercase font-semibold">Tanpa Keterangan</td>
                                        <td className="px-3.5 py-2.5 text-center text-slate-950 font-black">{printAbsensi.tanpaKet} Hari</td>
                                      </tr>
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </div>

                          </div>

                          {/* Section V: Signature Block */}
                          <div className="pt-12 border-t border-slate-150 grid grid-cols-2 gap-y-12 text-center text-[12px] text-slate-900 leading-relaxed max-w-2xl mx-auto w-full break-before-avoid">
                            {/* Top Left: Orang Tua */}
                            <div className="flex flex-col items-center justify-between">
                              <p className="mb-20 font-bold">Mengetahui,<br />Orang Tua/Wali,</p>
                              <div className="border-b-2 border-slate-900 w-3/4"></div>
                            </div>

                            {/* Top Right: Wali Kelas */}
                            <div className="flex flex-col items-center justify-between">
                              <p className="mb-20 font-bold">
                                {printCity}, {formatIndonesianDate(state.dataSekolah.tglRaport)}<br />
                                Wali Kelas,
                              </p>
                              <div>
                                <p className="font-bold underline decoration-slate-900 underline-offset-4">
                                  {(printKelasItem?.waliKelas || "WALIKELAS PAUD").replace(/S\.SOS/g, "S.Sos").replace(/S\.SOS\./g, "S.Sos.")}
                                </p>
                                <p className="text-[10px] font-medium mt-1">NUPTK: {printKelasItem?.nuptkNgty || "-"}</p>
                              </div>
                            </div>

                            {/* Bottom Center: Kepala Sekolah */}
                            <div className="col-span-2 flex flex-col items-center justify-between mt-4">
                              <p className="mb-20 font-bold">Mengetahui,<br />Kepala Sekolah</p>
                              <div className="text-center">
                                <p className="font-bold underline decoration-slate-900 underline-offset-4">
                                  {(state.dataSekolah.kepalaSekolah || "POPPY RISCA DEWANTI, S.T.P.").replace(/S\.SOS/g, "S.Sos").replace(/S\.SOS\./g, "S.Sos.")}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                    </div>
                  );
                })()
              ) : (
                <div className="bg-white p-12 text-center border rounded-xl shadow-sm text-neutral-400 no-print font-medium">
                  Raport belum siap dipreview. Silakan pilih identitas Kelompok Kelas dan nama Siswa yang sesuai di atas.
                </div>
              )}

            </div>
          )}

          {/* TAB H: PENGATURAN SEKOLAH & BACKUP */}
          {activeTab === "pengaturan" && (
            <div className="space-y-6 animate-fade-in no-print">
              <div>
                <h2 className="text-xl font-bold text-slate-800 font-display">Pengaturan Satuan Pendidikan & Cadangan</h2>
                <p className="text-xs text-neutral-400">Sesuaikan data kop sekolah, tahun ajaran aktif, logo, dsn backup seluruh data lokal.</p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* SCHOOL DETAILS FORM */}
                <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
                  <span className="text-xs font-bold text-indigo-800 tracking-wider block uppercase border-b border-slate-100 pb-2">Detail Identitas Sekolah</span>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">Nama Satuan PAUD / TK *</label>
                      <input
                        type="text"
                        value={state.dataSekolah.namaSekolah}
                        onChange={(e) => handleUpdateSchool("namaSekolah", e.target.value)}
                        className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg font-semibold focus:outline-indigo-600"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">Alamat Lembaga Sekolah Lengkap *</label>
                      <textarea
                        rows={3}
                        value={state.dataSekolah.alamat}
                        onChange={(e) => handleUpdateSchool("alamat", e.target.value)}
                        className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg font-medium focus:outline-indigo-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Nama Kepala Sekolah *</label>
                      <input
                        type="text"
                        value={state.dataSekolah.kepalaSekolah}
                        onChange={(e) => handleUpdateSchool("kepalaSekolah", e.target.value)}
                        className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg font-medium focus:outline-indigo-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">NPSN Sekolah / Lembaga</label>
                      <input
                        type="text"
                        value={state.dataSekolah.npsn || ""}
                        onChange={(e) => handleUpdateSchool("npsn", e.target.value)}
                        placeholder="Contoh: 69835194"
                        className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg font-medium focus:outline-indigo-600"
                      />
                    </div>


                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Logo Raport (Ukuran Optimal 150x150)</label>
                      {state.dataSekolah.logo && (
                        <div className="mb-2 flex items-center gap-2 border border-slate-100 p-1.5 rounded-lg bg-slate-50/50 w-fit">
                          <img src={state.dataSekolah.logo} alt="Preview Logo" className="w-12 h-12 object-contain rounded border bg-white" />
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleLogoUpload(e, "logo")}
                        className="w-full text-xs border border-slate-200 px-3 py-1.5 rounded-lg bg-white file:mr-4 file:py-1 file:px-2 file:border-0 file:rounded file:bg-slate-100 hover:file:bg-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Logo Sidebar</label>
                      {state.dataSekolah.logoSidebar && (
                        <div className="mb-2 flex items-center gap-2 border border-slate-100 p-1.5 rounded-lg bg-slate-50/50 w-fit">
                          <img src={state.dataSekolah.logoSidebar} alt="Preview Sidebar" className="w-12 h-12 object-contain rounded border bg-white" />
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleLogoUpload(e, "logoSidebar")}
                        className="w-full text-xs border border-slate-200 px-3 py-1.5 rounded-lg bg-white file:mr-4 file:py-1 file:px-2 file:border-0 file:rounded file:bg-slate-100 hover:file:bg-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Logo Form Login</label>
                      {state.dataSekolah.logoLogin && (
                        <div className="mb-2 flex items-center gap-2 border border-slate-100 p-1.5 rounded-lg bg-slate-50/50 w-fit">
                          <img src={state.dataSekolah.logoLogin} alt="Preview Login" className="w-12 h-12 object-contain rounded border bg-white" />
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleLogoUpload(e, "logoLogin")}
                        className="w-full text-xs border border-slate-200 px-3 py-1.5 rounded-lg bg-white file:mr-4 file:py-1 file:px-2 file:border-0 file:rounded file:bg-slate-100 hover:file:bg-slate-200"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Semester Laporan</label>
                      <select
                        value={state.dataSekolah.semester}
                        onChange={(e) => handleUpdateSchool("semester", e.target.value)}
                        className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium"
                      >
                        <option value="1 (Ganjil)">1 (Ganjil)</option>
                        <option value="2 (Genap)">2 (Genap)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tahun Pelajaran Aktif</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Contoh: 2025/2026"
                          value={thAjaranDraft}
                          onChange={(e) => setThAjaranDraft(e.target.value)}
                          onBlur={() => {
                            const trimmed = thAjaranDraft.trim();
                            if (trimmed && trimmed !== state.dataSekolah.thAjaran) {
                              handleUpdateSchool("thAjaran", trimmed);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const trimmed = thAjaranDraft.trim();
                              if (trimmed && trimmed !== state.dataSekolah.thAjaran) {
                                handleUpdateSchool("thAjaran", trimmed);
                                showToast(`Tahun Pelajaran aktif diubah ke ${trimmed}`, "success");
                              }
                            }
                          }}
                          className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg font-medium focus:outline-emerald-600"
                        />
                        {thAjaranDraft.trim() && thAjaranDraft.trim() !== state.dataSekolah.thAjaran && (
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = thAjaranDraft.trim();
                              handleUpdateSchool("thAjaran", trimmed);
                              showToast(`Tahun Pelajaran aktif diubah ke ${trimmed}`, "success");
                            }}
                            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer"
                          >
                            Terapkan
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">Tanggal Cetak Raport</label>
                      <input
                        type="date"
                        value={state.dataSekolah.tglRaport}
                        onChange={(e) => handleUpdateSchool("tglRaport", e.target.value)}
                        className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg font-medium focus:outline-emerald-600 focus:ring-1 focus:ring-emerald-600 text-slate-800"
                      />
                    </div>

                    {/* FITUR AMBIL DATA LAMA */}
                    <div className="md:col-span-2 border-t border-slate-100 pt-5 mt-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-bold text-emerald-800 tracking-wider block uppercase">Fitur Salin / Ambil Data Master (Tahun Berbeda)</span>
                        <span className="bg-emerald-100 text-emerald-700 text-[9px] font-extrabold px-1.5 py-0.5 rounded uppercase">Admin</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mb-4 leading-relaxed">
                        Jika Anda beralih ke Tahun Pelajaran baru (sehingga semua data kosong), gunakan fitur ini untuk mengambil atau duplikasi data master dari tahun pelajaran sebelumnya tanpa perlu input ulang dari nol.
                      </p>
                      
                      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">Tahun Pelajaran Asal</label>
                            <input
                              type="text"
                              placeholder="Contoh: 2024/2025"
                              value={sourceYearImport}
                              onChange={(e) => setSourceYearImport(e.target.value)}
                              className="w-full text-xs font-semibold border border-slate-200 px-3 py-2 rounded-lg bg-white placeholder-slate-400 focus:outline-emerald-600 text-slate-800"
                            />
                            <p className="text-[10px] text-slate-400 mt-1">Masukkan persis tahun asal.</p>
                          </div>
                          
                          <div className="md:col-span-2">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <button
                                type="button"
                                disabled={importingPrevData}
                                onClick={() => handleImportPreviousData('siswa', sourceYearImport)}
                                className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold transition shadow-sm cursor-pointer"
                              >
                                📥 Ambil Siswa Lama
                              </button>
                              
                              <button
                                type="button"
                                disabled={importingPrevData}
                                onClick={() => handleImportPreviousData('intra', sourceYearImport)}
                                className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold transition shadow-sm cursor-pointer"
                              >
                                📖 Ambil Intrakurikuler
                              </button>
                              
                              <button
                                type="button"
                                disabled={importingPrevData}
                                onClick={() => handleImportPreviousData('kokuri', sourceYearImport)}
                                className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold transition shadow-sm cursor-pointer"
                              >
                                🎨 Ambil Kokurikuler
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="md:col-span-2 border-t border-slate-100 pt-4 mt-2">
                      <span className="text-xs font-bold text-emerald-800 tracking-wider block uppercase mb-3">Integrasi Model AI Penilai (Gemini / Groq)</span>
                      
                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-800 mb-1.5">Pilihan Engine Penilaian Otomatis</label>
                          <select
                            value={state.dataSekolah.useGroq ? "groq" : "gemini"}
                            onChange={(e) => handleUpdateSchool("useGroq", e.target.value === "groq")}
                            className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium focus:outline-emerald-600 focus:ring-1 focus:ring-emerald-600 text-slate-800"
                          >
                            <option value="gemini">Google Gemini AI (Bawaan Aplikasi)</option>
                            <option value="groq">Groq AI (Menggunakan API Key Pribadi)</option>
                          </select>
                        </div>

                        {state.dataSekolah.useGroq && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-emerald-50/40 border border-emerald-100 animate-fade-in text-slate-800">
                            <div className="md:col-span-2">
                              <label className="block text-xs font-semibold text-emerald-950 mb-1">Groq API Key *</label>
                              <input
                                type="password"
                                placeholder="gsk_..."
                                value={state.dataSekolah.groqApiKey || ""}
                                onChange={(e) => handleUpdateSchool("groqApiKey", e.target.value)}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg font-mono focus:outline-emerald-600 focus:ring-1 focus:ring-emerald-600 text-slate-800 bg-white"
                              />
                              <p className="text-[11px] text-emerald-800/80 mt-1">Dapatkan kunci API Anda secara gratis atau berbayar di console.groq.com</p>
                            </div>

                            <div className="md:col-span-2">
                              <label className="block text-xs font-semibold text-emerald-950 mb-1">Model Groq yang Digunakan</label>
                              <select
                                value={state.dataSekolah.groqModel || "llama-3.3-70b-versatile"}
                                onChange={(e) => handleUpdateSchool("groqModel", e.target.value)}
                                className="w-full text-sm border border-slate-200 px-3 py-2 rounded-lg bg-white font-medium focus:outline-emerald-600 focus:ring-1 focus:ring-emerald-600 text-slate-800"
                              >
                                <option value="llama-3.3-70b-versatile">Llama 3.3 70B Versatile (Sangat Cerdas, Direkomendasikan)</option>
                                <option value="llama-3.1-8b-instant">Llama 3.1 8B Instant (Sangat Cepat)</option>
                                <option value="mixtral-8x7b-32768">Mixtral 8x7B (Handal)</option>
                                <option value="gemma2-9b-it">Gemma 2 9B (Optimasi Google)</option>
                              </select>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                   {/* BACKUP & RESTORE SIDEBAR */}
                <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between h-fit space-y-4">
                  <div>
                    <span className="text-xs font-bold text-emerald-800 tracking-wider block uppercase border-b border-slate-100 pb-2">Amankan Cadangan Laporan</span>
                    <p className="text-xs text-neutral-500 leading-relaxed mt-2.5">
                      Seluruh data Anda kini disimpan secara otomatis pada Cloud Firestore database secara real-time. Untuk keamanan luring atau migrasi instan, Anda dapat mencadangkan basis data kapan saja ke berkas .JSON lokal.
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-2">
                    <button
                      onClick={handleExportData}
                      className="w-full bg-slate-900 hover:bg-slate-800 text-white py-2.5 px-4 rounded-lg text-xs font-bold flex items-center justify-center gap-2 shadow transition"
                    >
                      <Download className="w-4 h-4 text-emerald-400" /> Unduh Backup Database (.JSON)
                    </button>

                    {currentUserProfile?.role === "admin" && (
                      <div className="border-t border-slate-100 pt-3 flex flex-col gap-1">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Pulihkan Data dari Pencadangan</label>
                        <input
                          type="file"
                          accept=".json"
                          onChange={handleImportData}
                          className="w-full text-xs text-slate-500 file:mr-3 file:py-1 file:px-2 file:border-0 file:rounded file:bg-slate-100 hover:file:bg-slate-200"
                        />
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* USER PROFILE & ROLE MANAGEMENT (Admins Only) */}
              {currentUserProfile?.role === "admin" && (
                <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-6">
                  <div className="border-b border-slate-150 pb-2">
                    <span className="text-xs font-bold text-indigo-850 tracking-wider block uppercase mb-1">Kelola Akun Guru & Admin Sekolah</span>
                    <p className="text-xs text-neutral-400">Sebagai Admin Utama, Anda dapat memantau pengguna terdaftar, menambahkan guru baru dengan username/password, serta menyesuaikan peran.</p>
                  </div>

                  {/* FORM TAMBAH GURU */}
                  <form onSubmit={handleCreateTeacherAccount} className="p-4 bg-slate-50 border border-slate-100 rounded-xl space-y-3">
                    <span className="text-xs font-bold text-indigo-900 uppercase block">Tambah Akun Username Guru/Admin Baru</span>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nama Lengkap</label>
                        <input
                          type="text"
                          required
                          value={newTeacherNama}
                          onChange={(e) => setNewTeacherNama(e.target.value)}
                          placeholder="Contoh: Bu Indah Puspita, S.Pd"
                          className="w-full text-xs p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nama Pengguna (Username)</label>
                        <input
                          type="text"
                          required
                          value={newTeacherUsername}
                          onChange={(e) => setNewTeacherUsername(e.target.value.toLowerCase().replace(/\s+/g, ""))}
                          placeholder="Contoh: indah"
                          className="w-full text-xs p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Kata Sandi (Password)</label>
                        <input
                          type="text"
                          required
                          value={newTeacherPassword}
                          onChange={(e) => setNewTeacherPassword(e.target.value)}
                          placeholder="Min. 6 karakter"
                          className="w-full text-xs p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Peran Akses</label>
                        <select
                          value={newTeacherRole}
                          onChange={(e) => setNewTeacherRole(e.target.value as "admin" | "guru")}
                          className="w-full text-xs p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
                        >
                          <option value="guru">GURU (Akses Input Nilai & Siswa)</option>
                          <option value="admin">ADMIN (Akses Penuh Pengaturan)</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="py-1.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition flex items-center gap-1.5 shadow"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tambahkan Pengguna
                      </button>
                    </div>
                  </form>
                  
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-500 font-bold bg-slate-50/50 uppercase tracking-wider text-[10px]">
                          <th className="py-2.5 px-3">Nama Lengkap</th>
                          <th className="py-2.5 px-3">Username (Nama Pengguna)</th>
                          <th className="py-2.5 px-3">Kata Sandi</th>
                          <th className="py-2.5 px-3">Peran Saat Ini</th>
                          <th className="py-2.5 px-3">Kelas Diampu</th>
                          <th className="py-2.5 px-3 text-right">Tindakan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allUsersList.filter(u => u.username !== "admin_anchor" && u.email !== "admin_anchor").length > 0 ? (
                          allUsersList.filter(u => u.username !== "admin_anchor" && u.email !== "admin_anchor").map((usr, usrIdx) => {
                            const usrEmail = (usr.email || "").trim().toLowerCase();
                            const usrNama = (usr.nama || "").trim().toLowerCase();
                            const usrUsername = (usr.username || "").trim().toLowerCase();
                            const assignedClasses = state.kelas.filter(k => {
                              const eUid = (k.waliKelasUid || "").trim();
                              const eEmail = (k.waliKelasEmail || "").trim().toLowerCase();
                              if (eUid || eEmail) {
                                return (
                                  (Boolean(usr.uid) && eUid === usr.uid) ||
                                  (Boolean(usrUsername) && eUid === `temp_${usrUsername}`) ||
                                  (Boolean(usrEmail) && eEmail === usrEmail)
                                );
                              }
                              const wk = (k.waliKelas || "").trim().toLowerCase();
                              if (!wk) return false;
                              const matchName = Boolean(usrNama) && (wk === usrNama || (usrNama.length >= 3 && wk.includes(usrNama)) || (wk.length >= 3 && usrNama.includes(wk)));
                              const matchUname = Boolean(usrUsername) && (wk === usrUsername || (usrUsername.length >= 3 && wk.includes(usrUsername)));
                              return matchName || matchUname;
                            });

                            return (
                            <tr key={usr.uid || `user-${usrIdx}`} className="border-b border-slate-50 hover:bg-slate-50/50">
                              <td className="py-3 px-3 font-semibold text-slate-700">{usr.nama}</td>
                              <td className="py-3 px-3 text-slate-500 font-mono">{usr.username || (usr.email ? usr.email.split("@")[0] : "") || "—"}</td>
                              <td className="py-3 px-3 font-mono text-slate-550">
                                {usr.password ? usr.password : <span className="text-slate-350 italic text-[10px]">Kredensial Google</span>}
                              </td>
                              <td className="py-3 px-3">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  usr.role === "admin" 
                                    ? "bg-purple-100 text-purple-700 border border-purple-200" 
                                    : "bg-teal-100 text-teal-700 border border-teal-200"
                                }`}>
                                  {(usr.role || "guru").toUpperCase()}
                                </span>
                              </td>
                              <td className="py-3 px-3">
                                {usr.role === "admin" ? (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-100">
                                    Semua Kelas (Admin)
                                  </span>
                                ) : assignedClasses.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {assignedClasses.map(cls => (
                                      <span key={cls.id} className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        {cls.namaKelas}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                    Belum Ditautkan
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {/* Edit Password Button for Username Users */}
                                  {usr.username && usr.uid !== currentUser?.uid && (
                                    <button
                                      onClick={() => {
                                        setUserToEditPassword(usr);
                                        setNewPasswordValue(usr.password || "");
                                      }}
                                      className="text-[10px] bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold px-2 py-1 rounded"
                                    >
                                      Sandi
                                    </button>
                                  )}

                                  {usr.uid !== currentUser?.uid ? (
                                    <>
                                      <button
                                        onClick={() => {
                                          setUserToChangeRole(usr);
                                          setTargetRoleValue(usr.role === "admin" ? "guru" : "admin");
                                        }}
                                        className="text-[10px] bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-bold px-2.5 py-1 rounded-lg transition"
                                      >
                                        Ubah Peran
                                      </button>
                                      <button
                                        onClick={() => {
                                          setUserToDelete(usr);
                                        }}
                                        className="text-[10px] bg-red-50 hover:bg-red-100 border border-red-200 text-red-650 font-bold p-1.5 rounded-lg transition flex items-center justify-center"
                                        title="Hapus Pengguna"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  ) : (
                                    <span className="text-[10px] text-neutral-400 italic">Akun Anda</span>
                                  )}
                                </div>
                              </td>
                            </tr>
                            );
                          })
                        ) : (
                          <tr key="empty-users">
                            <td colSpan={6} className="text-center py-6 text-slate-400 italic">Memuat daftar pengguna...</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            </div>
          )}

        </div>

      </main>

      {/* Toast Notification Container */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-[100] shadow-2xl rounded-xl border border-slate-200">
          <div className={`p-4 rounded-xl flex items-center gap-3 text-xs font-semibold ${
            toastMessage.type === "success" 
              ? "bg-emerald-50 text-emerald-800 border-l-4 border-emerald-500" 
              : toastMessage.type === "error"
              ? "bg-rose-50 text-rose-800 border-l-4 border-rose-500"
              : "bg-blue-50 text-blue-800 border-l-4 border-blue-500"
          }`}>
            <div className="flex-1">{toastMessage.text}</div>
            <button 
              onClick={() => setToastMessage(null)} 
              className="hover:bg-slate-200/50 p-1 rounded transition ml-2 text-slate-400 hover:text-slate-700 font-bold"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Custom Delete User Confirmation Modal */}
      {userToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex gap-3 items-start">
              <div className="p-2.5 bg-rose-100 rounded-full text-rose-600 flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-tight">Hapus Akun Pengguna?</h3>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  Apakah Anda yakin ingin menghapus akun guru/staf bernama <strong className="text-slate-800">{userToDelete.nama}</strong> ({userToDelete.username || userToDelete.email})?
                </p>
              </div>
            </div>
            
            <div className="p-3 bg-rose-50 border border-rose-100/50 rounded-xl">
              <p className="text-[10px] text-rose-700 font-medium">⚠️ Tindakan ini permanen. Semua pengaturan peran dan kredensial masuk pengguna ini akan segera dihapus dari data sistem.</p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition shadow-lg shadow-rose-600/20"
              >
                Ya, Hapus Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Kelas Confirmation Modal */}
      {kelasToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-sm w-full p-6 shadow-2xl space-y-4 animate-fade-in">
            <div className="flex gap-3 items-start">
              <div className="p-2.5 bg-rose-100 rounded-full text-rose-600 flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-tight">Hapus Kelompok Kelas?</h3>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  Apakah Anda yakin ingin menghapus kelas <strong className="text-slate-800">{kelasToDelete.namaKelas}</strong>? 
                  Semua siswa yang terdaftar di kelas ini akan kehilangan referensi kelas.
                </p>
              </div>
            </div>
            
            <div className="p-3 bg-rose-50 border border-rose-100/50 rounded-xl">
              <p className="text-[10px] text-rose-700 font-medium">⚠️ Tindakan ini tidak dapat dibatalkan.</p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setKelasToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDeleteKelas}
                className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition shadow-lg shadow-rose-600/20"
              >
                Hapus Kelas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Siswa Confirmation Modal */}
      {siswaToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-sm w-full p-6 shadow-2xl space-y-4 animate-fade-in">
            <div className="flex gap-3 items-start">
              <div className="p-2.5 bg-rose-100 rounded-full text-rose-600 flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-tight">Hapus Data Siswa?</h3>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  Apakah Anda yakin ingin menghapus data siswa <strong className="text-slate-800">{siswaToDelete.namaSiswa}</strong>?
                </p>
              </div>
            </div>
            
            <div className="p-3 bg-rose-50 border border-rose-100/50 rounded-xl">
              <p className="text-[10px] text-rose-700 font-medium">⚠️ Peringatan: Tindakan ini akan menghapus <strong>seluruh data siswa beserta nilai, absensi, dan catatan raportnya</strong> secara permanen.</p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSiswaToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSiswa}
                className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition shadow-lg shadow-rose-600/20"
              >
                Ya, Hapus Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Kategori Confirmation Modal */}
      {kategoriToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-sm w-full p-6 shadow-2xl space-y-4 animate-fade-in">
            <div className="flex gap-3 items-start">
              <div className="p-2.5 bg-rose-100 rounded-full text-rose-600 flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-tight">Hapus Kategori?</h3>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  Apakah Anda yakin ingin menghapus kategori <strong className="text-slate-800">{kategoriToDelete.namaKategori}</strong>?
                </p>
              </div>
            </div>
            
            <div className="p-3 bg-rose-50 border border-rose-100/50 rounded-xl">
              <p className="text-[10px] text-rose-700 font-medium">⚠️ Peringatan: Tindakan ini akan menghapus <strong>seluruh Tujuan Pembelajaran (TP) dan nilai terkait</strong> dalam kategori ini pada semua kelas secara permanen.</p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setKategoriToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteKategori}
                className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition shadow-lg shadow-rose-600/20"
              >
                Ya, Hapus Kategori
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete TP Confirmation Modal */}
      {tpToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-sm w-full p-6 shadow-2xl space-y-4 animate-fade-in">
            <div className="flex gap-3 items-start">
              <div className="p-2.5 bg-rose-100 rounded-full text-rose-600 flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-tight font-display">Hapus Tujuan Pembelajaran?</h3>
                <p className="text-xs text-neutral-500 leading-relaxed font-sans">
                  Apakah Anda yakin ingin menghapus Tujuan Pembelajaran: <span className="font-semibold text-slate-800">&ldquo;{tpToDelete.deskripsi.length > 60 ? tpToDelete.deskripsi.substring(0, 60) + "..." : tpToDelete.deskripsi}&rdquo;</span>?
                </p>
              </div>
            </div>
            
            <div className="p-3 bg-rose-50 border border-rose-100/50 rounded-xl font-sans">
              <p className="text-[10px] text-rose-700 font-medium">⚠️ Peringatan: Tindakan ini akan menghapus <strong>Tujuan Pembelajaran ini beserta data nilai terkait</strong> pada semua siswa secara permanen.</p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setTpToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition font-sans"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTp}
                className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition shadow-lg shadow-rose-600/20 font-sans"
              >
                Ya, Hapus TP
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Edit Password Modal */}
      {userToEditPassword && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-indigo-900 uppercase tracking-tight">Ubah Kata Sandi</h3>
              <p className="text-xs text-neutral-400">Tentukan kata sandi baru untuk pengguna <strong className="text-slate-700">{userToEditPassword.nama}</strong>.</p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nama Pengguna (Username)</label>
                <input
                  type="text"
                  disabled
                  value={userToEditPassword.username || ""}
                  className="w-full text-xs p-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-500 font-mono focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Kata Sandi Baru (Min. 6 Karakter)</label>
                <input
                  type="text"
                  value={newPasswordValue}
                  onChange={(e) => setNewPasswordValue(e.target.value)}
                  placeholder="Masukkan kata sandi baru"
                  className="w-full text-xs p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setUserToEditPassword(null);
                  setNewPasswordValue("");
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmEditPassword}
                className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition shadow-lg shadow-indigo-600/20"
              >
                Simpan Kata Sandi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Change Role Modal */}
      {userToChangeRole && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex gap-3 items-start">
              <div className="p-2.5 bg-indigo-100 rounded-full text-indigo-600 flex-shrink-0 animate-pulse">
                <Settings className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-indigo-900 uppercase tracking-tight">Ubah Peran Pengguna?</h3>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  Apakah Anda yakin ingin mengganti peran <strong className="text-slate-800">{userToChangeRole.nama}</strong> menjadi:
                </p>
              </div>
            </div>

            <div className="flex justify-center py-2">
              <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-full">
                {targetRoleValue === "admin" ? "ADMIN (Akses Penuh)" : "GURU (Akses Input Raport)"}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setUserToChangeRole(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmChangeRole}
                className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition shadow-lg shadow-indigo-600/20"
              >
                Ubah Peran
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah/Ubah Tujuan Pembelajaran */}
      {showAddTp && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-xl w-full p-6 shadow-2xl space-y-5 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-100 rounded-xl text-indigo-600">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 tracking-tight font-display">
                    {editingTp ? "Ubah Tujuan Pembelajaran" : "Tambah Tujuan Pembelajaran"}
                  </h3>
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider italic">
                    Intrakurikuler &bull; {editingTp ? "Update Data" : "Data Baru"}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowAddTp(false);
                  setEditingTp(null);
                }}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 transition"
              >
                <Plus className="w-5 h-5 rotate-45" />
              </button>
            </div>

            <form onSubmit={handleAddTp} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1.5 tracking-wide">Target Kelas</label>
                  <select
                    value={tpForm.idKelas}
                    onChange={(e) => setTpForm({ ...tpForm, idKelas: e.target.value })}
                    required
                    className="w-full text-xs border border-slate-200 px-3 py-2.5 rounded-xl bg-slate-50 focus:bg-white transition outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 font-medium"
                  >
                    <option value="">-- Pilih Kelas --</option>
                    {state.kelas.map((k) => (
                      <option key={k.id} value={k.id}>{k.namaKelas}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1.5 tracking-wide">Kategori Capaian</label>
                  <select
                    value={tpForm.idKategori}
                    onChange={(e) => setTpForm({ ...tpForm, idKategori: e.target.value })}
                    required
                    className="w-full text-xs border border-slate-200 px-3 py-2.5 rounded-xl bg-slate-50 focus:bg-white transition outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 font-medium"
                  >
                    {state.kategoriIntrakurikuler.map((kat) => (
                      <option key={kat.id} value={kat.id}>{kat.namaKategori}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1.5 tracking-wide">Deskripsi Tujuan Pembelajaran (TP)</label>
                <textarea
                  rows={3}
                  placeholder="Contoh: Mengenal tata cara berdoa sebelum dan setelah melakukan aktivitas harian."
                  value={tpForm.deskripsi}
                  onChange={(e) => setTpForm({ ...tpForm, deskripsi: e.target.value })}
                  required
                  className="w-full text-xs border border-slate-200 px-3 py-2.5 rounded-xl bg-slate-50 focus:bg-white transition outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 font-medium leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1.5 tracking-wide">Aktivitas / Metode</label>
                <textarea
                  rows={3}
                  placeholder="Contoh: Menggunakan metode bercerita, demonstrasi, dan praktik langsung."
                  value={tpForm.aktivitasMetode}
                  onChange={(e) => setTpForm({ ...tpForm, aktivitasMetode: e.target.value })}
                  className="w-full text-xs border border-slate-200 px-3 py-2.5 rounded-xl bg-slate-50 focus:bg-white transition outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 font-medium leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddTp(false);
                    setEditingTp(null);
                  }}
                  className="px-5 py-2.5 text-xs font-bold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition font-sans"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition shadow-lg shadow-indigo-600/20 flex items-center gap-2 font-sans"
                >
                  <Save className="w-4 h-4" />
                  {editingTp ? "Simpan Perubahan TP" : "Simpan TP Baru"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Kelola Kategori Intrakurikuler */}
      {showAddKategori && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-2xl w-full p-6 shadow-2xl space-y-6 animate-fade-in flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-slate-100 rounded-xl text-slate-600">
                  <Folder className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 tracking-tight font-display">Kelola Kategori Intrakurikuler</h3>
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider italic">Pengaturan Master Kategori</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowAddKategori(false);
                  setEditingKategori(null);
                  setKategoriForm({ namaKategori: "" });
                }}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 transition"
              >
                <Plus className="w-5 h-5 rotate-45" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-6 pr-1 custom-scrollbar">
              <div className="bg-slate-50/50 p-4 rounded-xl border border-dashed border-slate-200">
                <form onSubmit={handleSaveKategori} className="space-y-3">
                  <label className="block text-[10px] uppercase font-bold text-slate-500 tracking-wide">
                    {editingKategori ? "Ubah Nama Kategori" : "Tambah Kategori Baru"}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Masukkan nama kategori baru..."
                      value={kategoriForm.namaKategori}
                      onChange={(e) => setKategoriForm({ ...kategoriForm, namaKategori: e.target.value })}
                      required
                      className="flex-1 text-xs border border-slate-200 px-4 py-2.5 rounded-xl bg-white outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 font-medium shadow-sm"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm font-sans"
                    >
                      {editingKategori ? <Check className="w-4 h-4"/> : <Plus className="w-4 h-4"/>}
                      {editingKategori ? "Update" : "Tambah"}
                    </button>
                    {editingKategori && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingKategori(null);
                          setKategoriForm({ namaKategori: "" });
                        }}
                        className="p-2.5 bg-slate-200 hover:bg-slate-300 text-slate-600 rounded-xl transition"
                      >
                        <Plus className="w-4 h-4 rotate-45" />
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="space-y-2">
                <h4 className="text-[10px] uppercase font-bold text-slate-400 tracking-widest pl-1">Daftar Kategori Aktif ({state.kategoriIntrakurikuler.length})</h4>
                <div className="bg-white border border-slate-150 rounded-xl overflow-hidden divide-y divide-slate-100">
                  {state.kategoriIntrakurikuler.map((kat, idx) => (
                    <div key={kat.id || `kat-mgr-${idx}`} className="px-4 py-3 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] font-mono font-bold text-slate-300">{(idx + 1).toString().padStart(2, '0')}</span>
                        <span className="text-xs font-semibold text-slate-700 leading-snug">{kat.namaKategori}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditingKategori(kat);
                            setKategoriForm({ namaKategori: kat.namaKategori });
                          }}
                          className={`p-1.5 rounded-lg transition-colors ${editingKategori?.id === kat.id ? 'bg-indigo-100 text-indigo-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setKategoriToDelete(kat)}
                          className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-rose-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end flex-shrink-0">
              <button
                onClick={() => {
                  setShowAddKategori(false);
                  setEditingKategori(null);
                  setKategoriForm({ namaKategori: "" });
                }}
                className="px-6 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition shadow-lg shadow-slate-900/10 font-sans"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah/Ubah Subdimensi Kokurikuler (P5) */}
      {showAddSub && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-2xl w-full p-6 shadow-2xl space-y-5 animate-fade-in overflow-y-auto max-h-[95vh] custom-scrollbar">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-100 rounded-xl text-indigo-600">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 tracking-tight font-display">
                    {editingSub ? "Ubah Subdimensi Projek" : "Tambah Subdimensi Projek"}
                  </h3>
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider italic">
                    Kokurikuler (P5) &bull; {editingSub ? "Update Data" : "Data Baru"}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowAddSub(false);
                  setEditingSub(null);
                }}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 transition"
              >
                <Plus className="w-5 h-5 rotate-45" />
              </button>
            </div>

            <form onSubmit={handleAddSub} className="space-y-4">
              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1.5 tracking-wide">Target Kelompok Kelas</label>
                <select
                  value={subForm.idKelas}
                  onChange={(e) => setSubForm({ ...subForm, idKelas: e.target.value })}
                  required
                  className="w-full text-xs border border-slate-200 px-3 py-2.5 rounded-xl bg-slate-50 focus:bg-white transition outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 font-medium font-sans"
                >
                  <option value="">-- Pilih Kelas --</option>
                  {state.kelas.map((k) => (
                    <option key={k.id} value={k.id}>{k.namaKelas}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1.5 tracking-wide">Nama Subdimensi / Elemen Projek *</label>
                <textarea
                  rows={2}
                  placeholder="Contoh: Dimensi Gotong Royong: Menunjukkan inisiatif untuk bekerjasama..."
                  value={subForm.namaSubdimensi}
                  onChange={(e) => setSubForm({ ...subForm, namaSubdimensi: e.target.value })}
                  required
                  className="w-full text-xs border border-slate-200 px-3 py-2.5 rounded-xl bg-slate-50 focus:bg-white transition outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 font-medium leading-relaxed font-sans"
                />
              </div>

              <div className="space-y-4 pt-2 border-t border-slate-50">
                <h4 className="text-[10px] uppercase font-bold text-indigo-600 tracking-widest pl-1">Deskripsi Capaian per Tingkatan</h4>
                
                <div className="grid grid-cols-1 gap-4">
                  {state.labelP5.map((label) => {
                    const colors = [
                      { bg: "bg-emerald-500", text: "text-emerald-600", border: "border-emerald-500", light: "bg-emerald-50/10" },
                      { bg: "bg-sky-500", text: "text-sky-600", border: "border-sky-500", light: "bg-sky-50/10" },
                      { bg: "bg-indigo-500", text: "text-indigo-600", border: "border-indigo-500", light: "bg-indigo-50/10" },
                      { bg: "bg-amber-500", text: "text-amber-600", border: "border-amber-500", light: "bg-amber-50/10" },
                      { bg: "bg-rose-500", text: "text-rose-600", border: "border-rose-500", light: "bg-rose-50/10" },
                    ];
                    const rawIdx = ((Number(label.order) || 1) - 1) % colors.length;
                    const color = colors[rawIdx < 0 ? rawIdx + colors.length : rawIdx] || colors[0];
                    
                    return (
                      <div key={label.id} className="space-y-1.5">
                        <label className={`flex items-center gap-2 text-[10px] uppercase font-bold ${color.text} tracking-wide`}>
                          <div className={`w-2 h-2 rounded-full ${color.bg}`} /> {label.namaLabel}
                        </label>
                        <textarea
                          rows={2}
                          placeholder={`Deskripsi untuk kriteria ${label.namaLabel}...`}
                          value={subForm.capaian?.[label.id] || (label.namaLabel === "Berkembang" ? subForm.descBerkembang : label.namaLabel === "Cakap" ? subForm.descCakap : label.namaLabel === "Mahir" ? subForm.descMahir : "")}
                          onChange={(e) => setSubForm({ 
                            ...subForm, 
                            capaian: { ...subForm.capaian, [label.id]: e.target.value } 
                          })}
                          className={`w-full text-xs border border-slate-200 px-3 py-2.5 rounded-xl ${color.light} focus:bg-white transition outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium font-sans`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-50">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddSub(false);
                    setEditingSub(null);
                  }}
                  className="px-5 py-2.5 text-xs font-bold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition font-sans"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition shadow-lg shadow-indigo-600/20 flex items-center gap-2 font-sans"
                >
                  <Save className="w-4 h-4" />
                  {editingSub ? "Update Subdimensi" : "Simpan Subdimensi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Kelola Label P5 */}
      {showAddLabel && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-2xl w-full p-6 shadow-2xl space-y-6 animate-fade-in flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-slate-100 rounded-xl text-slate-600">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 tracking-tight font-display">Kelola Label Capaian Kokurikuler</h3>
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider italic">Pengaturan Tingkat Capaian P5</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowAddLabel(false);
                  setEditingLabel(null);
                  setLabelForm({ namaLabel: "", order: 0 });
                }}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 transition"
              >
                <Plus className="w-5 h-5 rotate-45" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-6 pr-1 custom-scrollbar">
              <div className="bg-slate-50/50 p-4 rounded-xl border border-dashed border-slate-200">
                <form onSubmit={handleSaveLabel} className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="md:col-span-3">
                      <label className="block text-[10px] uppercase font-bold text-slate-500 tracking-wide mb-1">
                        {editingLabel ? "Ubah Nama Label" : "Tambah Label Baru"}
                      </label>
                      <input
                        type="text"
                        placeholder="Contoh: Sangat Berkembang"
                        value={labelForm.namaLabel}
                        onChange={(e) => setLabelForm({ ...labelForm, namaLabel: e.target.value })}
                        required
                        className="w-full text-xs border border-slate-200 px-4 py-2.5 rounded-xl bg-white outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 font-medium shadow-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 tracking-wide mb-1">Urutan</label>
                      <input
                        type="number"
                        value={labelForm.order}
                        onChange={(e) => setLabelForm({ ...labelForm, order: Number(e.target.value) })}
                        className="w-full text-xs border border-slate-200 px-4 py-2.5 rounded-xl bg-white outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 font-medium shadow-sm"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm font-sans"
                    >
                      {editingLabel ? <Check className="w-4 h-4"/> : <Plus className="w-4 h-4"/>}
                      {editingLabel ? "Update Label" : "Tambah Label"}
                    </button>
                    {editingLabel && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingLabel(null);
                          setLabelForm({ namaLabel: "", order: 0 });
                        }}
                        className="p-2.5 bg-slate-200 hover:bg-slate-300 text-slate-600 rounded-xl transition"
                      >
                        <Plus className="w-4 h-4 rotate-45" />
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="space-y-2">
                <h4 className="text-[10px] uppercase font-bold text-slate-400 tracking-widest pl-1">Daftar Label Aktif ({state.labelP5.length})</h4>
                <div className="bg-white border border-slate-150 rounded-xl overflow-hidden divide-y divide-slate-100">
                  {state.labelP5.map((lbl, idx) => (
                    <div key={lbl.id || `lbl-mgr-${idx}`} className="px-4 py-3 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] font-mono font-bold text-slate-300">{(lbl.order || idx + 1).toString().padStart(2, '0')}</span>
                        <span className="text-xs font-semibold text-slate-700 leading-snug">{lbl.namaLabel}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditingLabel(lbl);
                            setLabelForm({ namaLabel: lbl.namaLabel, order: lbl.order });
                          }}
                          className={`p-1.5 rounded-lg transition-colors ${editingLabel?.id === lbl.id ? 'bg-indigo-100 text-indigo-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setLabelToDelete(lbl)}
                          className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-rose-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end flex-shrink-0">
              <button
                onClick={() => {
                  setShowAddLabel(false);
                  setEditingLabel(null);
                  setLabelForm({ namaLabel: "", order: 0 });
                }}
                className="px-6 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition shadow-lg shadow-slate-900/10 font-sans"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Label */}
      {labelToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[120] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-sm w-full p-6 shadow-2xl text-center space-y-4 animate-scale-in">
            <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-2">
              <Trash2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800 tracking-tight font-display">Hapus Label ini?</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed font-sans">
                Label <strong className="text-slate-700">&quot;{labelToDelete.namaLabel}&quot;</strong> akan dihapus. Deskripsi capaian yang terasosiasi dengan label ini pada butir subdimensi mungkin tidak akan ditampilkan lagi.
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setLabelToDelete(null)}
                className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-50 transition font-sans"
              >
                Batal
              </button>
              <button
                onClick={() => {
                  handleDeleteLabel(labelToDelete);
                  setLabelToDelete(null);
                }}
                className="flex-1 px-4 py-2.5 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700 transition shadow-lg shadow-rose-600/20 font-sans"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Subdimensi */}
      {subToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-150 max-w-sm w-full p-6 shadow-2xl text-center space-y-4 animate-scale-in">
            <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-2">
              <Trash2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800 tracking-tight font-display">Hapus Subdimensi ini?</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed font-sans">
                Data subdimensi <strong className="text-slate-700">&quot;{subToDelete.namaSubdimensi}&quot;</strong> akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setSubToDelete(null)}
                className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-50 transition font-sans"
              >
                Batal
              </button>
              <button
                onClick={async () => {
                   try {
                     const subId = subToDelete.id;
                     await deleteDoc(getSubdimensiRef(subId));
                     const relatedNilai = state.nilaiKokurikuler.filter(n => n.idSubdimensi === subId);
                     for (const item of relatedNilai) {
                       await deleteDoc(getNilaiKokuriRef(item.idSiswa, subId));
                     }
                     setSubToDelete(null);
                     showToast("Subdimensi berhasil dihapus", "success");
                   } catch (err) {
                     handleFirestoreError(err, OperationType.DELETE, "subdimensiKokurikuler");
                   }
                }}
                className="flex-1 px-4 py-2.5 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700 transition shadow-lg shadow-rose-600/20 font-sans"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
