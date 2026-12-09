// src/AppContent.tsx - UI rendering and handler functions
// State comes from contexts (Auth, Data, UI)
import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense, useTransition, useRef } from 'react';
import { supabase } from './lib/supabaseClient';
import { Plus, Search, Layout, CalendarRange, Briefcase, FileText, ListTodo, Loader2, Download, ClipboardList } from 'lucide-react';
import { Task, Status, Category, Priority, FilterState, User, ProjectDefinition, ViewMode, Feedback, FeedbackCategory, FeedbackStatus, DocumentTemplate, UserStatus, Attachment, Comment, ChristmasDecorationSettings, Announcement, DataInventoryItem, TaskActivity, Meeting, MeetingInviter } from '../types';
import Sidebar from './components/Sidebar';
import TaskCard from './components/TaskCard';
import LoginPage from './components/LoginPage';
import NotificationIcon from './components/NotificationIcon';
import { useNotifications } from './hooks/useNotifications';
import UserAvatar from './components/UserAvatar';
import SearchableSelect from './components/SearchableSelect';
import MobileNav from './components/MobileNav';
import ModalsContainer from './components/ModalsContainer';
import { useTaskShare } from './hooks/useTaskShare';
import { useDebounce } from './hooks/useDebounce';
import { useAuth } from './contexts/AuthContext';
import { useSidebar } from './contexts/SidebarContext';
// import { useData } from './contexts/DataContext'; // Deprecated
import { useTasks } from './contexts/TasksContext';
import { useProjects } from './contexts/ProjectsContext';
import { useMeetings } from './contexts/MeetingsContext';
import { useUsers } from './contexts/UsersContext';
import { useMasterData } from './contexts/MasterDataContext';
import { useAppContent } from './contexts/AppContentContext';
import { useUI } from './contexts/UIContext';
import { useEpics } from './contexts/EpicsContext';
import { useSubtasks } from './contexts/SubtasksContext';
import { useUserHandlers } from './hooks/useUserHandlers';
import { useDivision } from './contexts/DivisionContext';
import DivisionFilter from './components/DivisionFilter';
import { useTaskHandlers } from './hooks/useTaskHandlers';
import { useProjectHandlers } from './hooks/useProjectHandlers';
import { useEpicHandlers } from './hooks/useEpicHandlers';
import { useSubtaskHandlers } from './hooks/useSubtaskHandlers';
import { useMeetingHandlers } from './hooks/useMeetingHandlers';
import { useMasterDataHandlers } from './hooks/useMasterDataHandlers';
import { useTemplateHandlers } from './hooks/useTemplateHandlers';
import { useFeedbackHandlers } from './hooks/useFeedbackHandlers';
import { useMiscHandlers } from './hooks/useMiscHandlers';
import { useProjectHelpers } from './hooks/useProjectHelpers';
import { useUserActivity } from './hooks/useUserActivity';
import KanbanColumn from './components/KanbanColumn';
import PublicProjectView from './components/PublicProjectView';
import { isMenteriOrWakilMenteri } from './utils/authorization';
import { useModuleVisibility } from './hooks/useModuleVisibility';

// Lazy loaded heavy components
const Dashboard = lazy(() => import('./components/Dashboard'));
const ProjectOverview = lazy(() => import('./components/ProjectOverview'));
const UserManagement = lazy(() => import('./components/UserManagement'));
const WallOfFeedback = lazy(() => import('./components/WallOfFeedback'));
import TimelineView from './components/TimelineView'; // Static import for performance
// const TimelineView = lazy(() => import('./components/TimelineView')); // Removed lazy
const DocumentTemplates = lazy(() => import('./components/DocumentTemplates'));
const DataInventory = lazy(() => import('./components/DataInventory'));
const AnnouncementManager = lazy(() => import('./components/AnnouncementManager'));
const MeetingCalendar = lazy(() => import('./components/MeetingCalendar'));
const SuratListView = lazy(() => import('./components/SuratListView'));
const AddMeetingModal = lazy(() => import('./components/AddMeetingModal'));
const MeetingViewModal = lazy(() => import('./components/MeetingViewModal'));
const ActivityLogPage = lazy(() => import('./components/ActivityLogPage'));
const DisposisiListView = lazy(() => import('./components/DisposisiListView'));
const SatkerVisibilityManagement = lazy(() => import('./components/SatkerVisibilityManagement'));
const VisibilityAuditTrail = lazy(() => import('./components/VisibilityAuditTrail'));
const PelayananZoomPage = lazy(() => import('./components/PelayananZoomPage'));
const ModuleVisibilityManagement = lazy(() => import('./components/ModuleVisibilityManagement'));
const TaskExportModal = lazy(() => import('./components/TaskExportModal'));
const AnalitikPage = lazy(() => import('./components/AnalitikPage'));
const InventoriBMNPage = lazy(() => import('./components/InventoriBMNPage'));
const BudgetRealizationPage = lazy(() => import('./components/BudgetRealization/BudgetRealizationPage'));
const PenilaianArsipPage = lazy(() => import('./components/PenilaianArsipPage'));
const WfaLaporanPage = lazy(() => import('./components/WfaLaporanPage').then(module => ({ default: module.WfaLaporanPage })));
const AttendancePage = lazy(() => import('./components/AttendancePage').then(module => ({ default: module.AttendancePage })));
const UserAttendancePage = lazy(() => import('./components/UserAttendancePage').then(module => ({ default: module.UserAttendancePage })));
const PublicDeviceForm = lazy(() => import('./components/PublicDeviceForm'));
const YantiPortalPage = lazy(() => import('./components/YantiPortalPage'));
const ChatPage = lazy(() => import('./components/ChatPage'));
const SuratDisposisiDashboard = lazy(() => import('./components/SuratDisposisiDashboard'));
const ScrumBoard = lazy(() => import('./components/ScrumBoard'));
const MonitoringCapaianPage = lazy(() => import('./components/MonitoringCapaian/MonitoringCapaianPage'));


// Loading fallback
const PageLoader: React.FC = () => (
  <div className="flex-1 flex items-center justify-center bg-slate-50">
    <div className="flex flex-col items-center gap-3">
      <Loader2 className="animate-spin text-gov-600" size={40} />
      <span className="text-sm text-slate-500">Memuat...</span>
    </div>
  </div>
);


const AppContent: React.FC = () => {
  const [isPending, startTransition] = useTransition();
  const [shareToken, setShareToken] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('share');
    if (token) {
      setShareToken(token);
    } else {
      // Check if pathname contains a share token slug (e.g. /lpkra)
      const path = window.location.pathname.substring(1);
      // List of reserved paths that should not be interpreted as share token
      const reservedPaths = ['login', 'dashboard', 'settings', 'tasks', 'admin', 'surat', 'bmn', 'zoom', 'meeting', 'calendar', 'epic', 'feedback', 'document', 'auth', 'callback', 'reset-password', 'hadir'];
      if (path && !path.includes('/') && !reservedPaths.includes(path.toLowerCase()) && !path.includes('.')) {
        setShareToken(path);
      }
    }
  }, []);

  // ===== SIDEBAR STATE =====
  const { isCollapsed } = useSidebar();

  // ===== FROM AUTH CONTEXT =====
  const {
    session,
    currentUser,
    setCurrentUser,
    isLoadingAuth,
    authError,
    handleLogin,
    handleLogout
  } = useAuth();

  // Track active status activity of current user
  useUserActivity(currentUser);

  // ===== DATA HOOKS (Migrated from useData) =====
  const tasksContext = useTasks();
  const {
    tasks, setTasks,
    comments, setComments,
    taskActivities, setTaskActivities,
    allUniquePics,
    getMeetingsAsTasks,
    getFilteredTasks,
    fetchTasks,
    fetchComments,
    fetchTaskActivities,
    isTasksFetched
  } = tasksContext;

  const { projects, setProjects } = useProjects();
  const { epics, setEpics, getEpicsByProject, getEpicProgress } = useEpics();
  const { subtasks, setSubtasks } = useSubtasks();

  const {
    meetings, setMeetings,
    meetingInviters, setMeetingInviters,
    fetchMeetings
  } = useMeetings();

  const {
    allUsers, setAllUsers,
    taskAssignableUsers,
    userStatuses, setUserStatuses,
    fetchUsers // Use fetchUsers instead of fetchAllData
  } = useUsers();

  const {
    jabatanList, setJabatanList,
    subCategories, setSubCategories,
    masterCategories, setMasterCategories,
    masterSubCategories, setMasterSubCategories,
    categorySubcategoryRelations, setCategorySubcategoryRelations
  } = useMasterData();

  const {
    feedbacks, setFeedbacks,
    documentTemplates, setDocumentTemplates,
    templateFilePaths, setTemplateFilePaths,
    announcements, setAnnouncements,
    dataInventory, setDataInventory,
    christmasSettings, setChristmasSettings
  } = useAppContent();

  const fetchAllData = useCallback(async () => {
    // Re-implement fetchAllData if needed, or rely on individual context triggers
    // For manual refresh scenarios (like MiscHandlers)
    await fetchUsers();
    // ... others usually fetch on mount
  }, [fetchUsers]);

  // ===== UI STATE FROM CONTEXT =====
  const {
    // Shared State that was in useData
    activeTab, setActiveTab,
    filters, setFilters,
    viewMode, setViewMode,
    debouncedSearch, setDebouncedSearch,

    // Modal States
    isModalOpen, setIsModalOpen,
    isProjectModalOpen, setIsProjectModalOpen,
    isStatusModalOpen, setIsStatusModalOpen,
    isTaskViewModalOpen, setIsTaskViewModalOpen,
    isAnnouncementModalOpen, setIsAnnouncementModalOpen,
    isProfilePhotoModalOpen, setIsProfilePhotoModalOpen,
    isMeetingModalOpen, setIsMeetingModalOpen,
    isMeetingViewModalOpen, setIsMeetingViewModalOpen,
    isMeetingFromTask, setIsMeetingFromTask,
    // Editing States
    editingTask, setEditingTask,
    viewingTask, setViewingTask,
    editingProject, setEditingProject,
    editingAnnouncement, setEditingAnnouncement,
    editingMeeting, setEditingMeeting,
    viewingMeeting, setViewingMeeting,
    // Other UI State
    draggedTaskId, setDraggedTaskId,
    suratSubTab, setSuratSubTab,
    projectRefreshTrigger, triggerProjectRefresh,
    // Epic Modal States
    isEpicModalOpen, setIsEpicModalOpen,
    isEpicViewModalOpen, setIsEpicViewModalOpen,
    editingEpic, setEditingEpic,
    viewingEpic, setViewingEpic,
    defaultEpicProjectId, setDefaultEpicProjectId,
    // Notification & Confirm Modals
    notificationModal, showNotification, hideNotification,
    confirmModal, showConfirm, hideConfirm,
    showToast, hideToast,
    isActiveTasksModalOpen, setIsActiveTasksModalOpen
  } = useUI();

  const [highlightedSubtaskId, setHighlightedSubtaskId] = useState<string | null>(null);

  const currentUserActiveTasksCount = useMemo(() => {
    if (!currentUser) return 0;
    const activeTasksCount = tasks.filter(task => {
      if (task.isMeeting) return false;
      const picArray = Array.isArray(task.pic) ? task.pic : [task.pic];
      return picArray.includes(currentUser.name) && task.status !== Status.Done;
    }).length;

    const activeSubtasksCount = subtasks.filter(sub => {
      const picArray = sub.pic || [];
      return picArray.includes(currentUser.name) && sub.status !== Status.Done;
    }).length;

    return activeTasksCount + activeSubtasksCount;
  }, [tasks, subtasks, currentUser]);

  // ===== DIVISION CONTEXT =====
  const {
    shouldShowByDivisi,
    selectedDivisi,
    divisiUserNames,
    isInSelectedDivisi,
  } = useDivision();

  // Filter users by Satuan Kerja
  const divisionFilteredUsers = useMemo(() => {
    if (selectedDivisi === 'All') return taskAssignableUsers;
    return taskAssignableUsers.filter(u => isInSelectedDivisi(u.name));
  }, [taskAssignableUsers, selectedDivisi, isInSelectedDivisi]);

  // Filter announcements by Satuan Kerja
  const divisionFilteredAnnouncements = useMemo(() => {
    if (selectedDivisi === 'All') return announcements;
    return announcements.filter(a => shouldShowByDivisi(a.createdBy));
  }, [announcements, selectedDivisi, shouldShowByDivisi]);

  // ===== LOCAL UI STATE =====
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // ===== MODULE VISIBILITY & ACTIVE TAB MANAGEMENT =====
  const isMinister = useMemo(() => isMenteriOrWakilMenteri(currentUser), [currentUser]);
  const { isModuleVisible, visibleModules, loading: loadingVisibility } = useModuleVisibility(currentUser);

  useEffect(() => {
    if (loadingVisibility || !currentUser) return;

    if (isMinister) {
      if (activeTab !== 'Monitoring Capaian') {
        setActiveTab('Monitoring Capaian');
      }
      return;
    }

    // For non-minister, enforce visible module fallback if currently active tab is not visible
    const tabToModuleMap: Record<string, string> = {
      'Dashboard': 'Dashboard',
      'Tasks': 'Semua Task',
      'Semua Task': 'Semua Task',
      'Project': 'Project',
      'Scrum Board': 'Scrum Board',
      'Diskusi & Chat': 'Diskusi & Chat',
      'Daftar Surat': 'Surat & Kegiatan',
      'Daftar Disposisi': 'Surat & Kegiatan',
      'Jadwal Kegiatan': 'Surat & Kegiatan',
      'Dashboard Statistik': 'Surat & Kegiatan',
      'Dashboard Realisasi': 'Realisasi Anggaran',
      'Monitoring Anggaran': 'Realisasi Anggaran',
      'Daftar Transaksi': 'Realisasi Anggaran',
      'Laporan Anggaran': 'Realisasi Anggaran',
      'Master Anggaran': 'Realisasi Anggaran',
      'Inventori Data': 'Inventori Data',
      'Inventori BMN': 'Inventori BMN',
      'Pelayanan Zoom': 'Pelayanan Zoom',
      'Penilaian Arsip': 'Penilaian Arsip',
      'Laporan WFA': 'Laporan WFA',
      'Laporan Absensi': 'Laporan Absensi',
      'Absensi Saya': 'Absensi Saya',
      'Pengumuman': 'Pengumuman',
      'Saran Masukan': 'Saran Masukan',
      'Analitik': 'Analitik',
      'Monitoring Capaian': 'Monitoring Capaian'
    };

    const moduleName = tabToModuleMap[activeTab];
    if (moduleName && !isModuleVisible(moduleName) && currentUser.role !== 'Super Admin') {
      if (visibleModules.length > 0) {
        const fallback = visibleModules.includes('Dashboard') ? 'Dashboard' : visibleModules[0];
        setActiveTab(fallback);
      }
    }
  }, [currentUser, isMinister, activeTab, isModuleVisible, visibleModules, loadingVisibility, setActiveTab]);

  // ===== COMPUTED DATA =====
  // Compute meetingsAsTasks
  const meetingsAsTasks = useMemo(() =>
    getMeetingsAsTasks(meetings),
    [getMeetingsAsTasks, meetings]
  );

  // Convert subtasks to task-like structures
  const subtasksAsTasks = useMemo(() => {
    return subtasks.map(subtask => {
      const parent = tasks.find(t => t.id === subtask.parentTaskId);
      return {
        id: `subtask_${subtask.id}`,
        title: subtask.title,
        status: subtask.status,
        pic: subtask.pic || [],
        startDate: subtask.startDate || parent?.startDate || null,
        deadline: subtask.deadline || parent?.deadline || null,
        priority: subtask.priority || parent?.priority || Priority.Medium,
        projectId: parent?.projectId || null,
        epicId: parent?.epicId || null,
        categoryId: parent?.categoryId || null,
        subCategoryId: parent?.subCategoryId || null,
        category: parent?.category || Category.Lainnya,
        subCategory: parent?.subCategory || '',
        description: subtask.description || '',
        isSubtask: true,
        parentTaskId: subtask.parentTaskId,
        parentTaskTitle: parent?.title || 'Unknown Parent Task',
        attachments: subtask.attachments || [],
        links: [],
        blockedBy: [],
        checklists: subtask.checklists || [],
        createdBy: subtask.createdBy || parent?.createdBy || 'System',
        createdAt: subtask.createdAt,
        updatedAt: subtask.updatedAt || subtask.createdAt
      } as unknown as Task;
    });
  }, [subtasks, tasks]);

  // Compute allTasksWithMeetings including subtasks
  const allTasksWithMeetings = useMemo(() =>
    [...tasks, ...meetingsAsTasks, ...subtasksAsTasks],
    [tasks, meetingsAsTasks, subtasksAsTasks]
  );

  // Apply division filter to all tasks
  const divisionFilteredTasks = useMemo(() => {
    if (selectedDivisi === 'All') return allTasksWithMeetings;
    return allTasksWithMeetings.filter(task => {
      // Check by PIC (task.pic is string[] of names) and createdBy (string name)
      return shouldShowByDivisi(task.createdBy, task.pic);
    });
  }, [allTasksWithMeetings, selectedDivisi, shouldShowByDivisi]);

  // Compute filteredTasks (applies search and other filters on top of division filter)
  const filteredTasks = useMemo(() =>
    getFilteredTasks(
      divisionFilteredTasks,
      debouncedSearch,
      {
        category: filters.category,
        pic: filters.pic,
        priority: filters.priority,
        status: filters.status,
        projectId: filters.projectId,
        epicId: filters.epicId
      },
      activeTab
    ),
    [getFilteredTasks, divisionFilteredTasks, debouncedSearch, filters, activeTab]
  );

  // Alias for hooks that expect setProjectRefreshTrigger
  const setProjectRefreshTrigger = useCallback((fn: (prev: number) => number) => {
    triggerProjectRefresh();
  }, [triggerProjectRefresh]);

  // Share functionality
  const { shareState, openTaskShare, closeShare } = useTaskShare();

  // Lock regular Kanban board to 5 standard columns (Deploy Dev & VA/PT are exclusive to Sprint Kanban)
  const columns = [Status.ToDo, Status.InProgress, Status.Pending, Status.Review, Status.Done];

  // ===== LAZY LOADING: Fetch data based on active tab =====
  const visitedTabsRef = useRef<Set<string>>(new Set());
  
  useEffect(() => {
    if (!session) return;
    
    // Skip if already visited
    if (visitedTabsRef.current.has(activeTab)) return;
    visitedTabsRef.current.add(activeTab);

    const loadDataForTab = async () => {
      try {
        switch (activeTab) {
          case 'Dashboard':
            // Dashboard needs tasks and meetings for stats
            if (!isTasksFetched) {
              await Promise.all([
                fetchTasks(),
                fetchComments(),
                fetchTaskActivities()
              ]);
            }
            if (!meetings.length) {
              await fetchMeetings();
            }
            break;

          case 'Semua Task':
          case 'Timeline':
            // Task views need full task data
            if (!isTasksFetched) {
              await Promise.all([
                fetchTasks(),
                fetchComments(),
                fetchTaskActivities()
              ]);
            }
            break;

          case 'Diskusi & Chat':
            // Chat needs tasks, comments and meetings to be shared
            if (!isTasksFetched) {
              await Promise.all([
                fetchTasks(),
                fetchComments(),
                fetchTaskActivities()
              ]);
            }
            if (!meetings.length) {
              await fetchMeetings();
            }
            break;

          // Other tabs will load their data on-demand via their own contexts
          default:
            break;
        }
      } catch (error) {
        console.error(`[LazyLoad] Error loading data for ${activeTab}:`, error);
      }
    };

    loadDataForTab();
  }, [activeTab, session, isTasksFetched, fetchTasks, fetchComments, fetchTaskActivities, fetchMeetings, meetings.length]);

  // Reset category filter ketika pindah tab yang bukan 'Semua Task'
  useEffect(() => {
    if (activeTab !== 'Semua Task' && filters.category !== 'All') {
      setFilters(prev => ({ ...prev, category: 'All' }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Set default PIC filter based on user role when currentUser changes
  const previousUserId = useRef<string | null>(null);

  useEffect(() => {
    if (currentUser && currentUser.id !== previousUserId.current) {
      previousUserId.current = currentUser.id;

      // Jika Staff, set filter PIC default ke nama user tersebut
      // Jika Atasan/Super Admin, set filter PIC default ke 'All' (Semua)
      if (currentUser.role === 'Staff') {
        setFilters(prev => ({ ...prev, pic: currentUser.name }));
      } else {
        setFilters(prev => ({ ...prev, pic: 'All' }));
      }
    }
  }, [currentUser, setFilters]);

  // ===== HOOKS - imported handler functions =====
  // Navigation helpers (needed for useNotifications)
  const handleTaskNavigation = useCallback((taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      setViewingTask(task);
      setIsTaskViewModalOpen(true);
      // Don't change tab - just show the modal on current page
    }
  }, [tasks]);

  const handleMeetingNavigation = useCallback((meetingId: string) => {
    const meeting = meetings.find(m => m.id === meetingId);
    if (meeting) {
      setViewingMeeting(meeting);
      setIsMeetingViewModalOpen(true);
      // Don't change tab - just show the modal on current page
    }
  }, [meetings]);

  const handleDisposisiNavigation = useCallback((disposisiId: string) => {
    // Navigate to Daftar Disposisi and highlight the specific disposisi
    setActiveTab('Daftar Disposisi');
    // The DisposisiListView component will handle highlighting the specific disposisi
    // by checking the URL or a state parameter
  }, [setActiveTab]);

  // Modal helper
  const openNewTaskModal = useCallback(() => {
    setEditingTask(null);
    setIsModalOpen(true);
  }, []);

  // Notifications hook (needs navigation callbacks)
  const {
    notifications,
    createAssignmentNotification,
    createSubtaskAssignmentNotification,
    createCommentNotification,
    createMentionNotification,
    createMeetingNotification,
    markAsRead,
    markAllAsRead,
    handleNotificationClick,
    deleteNotification,
    dismissAllNotifications
  } = useNotifications({
    currentUser,
    tasks,
    subtasks,
    onTaskNavigation: handleTaskNavigation,
    onMeetingNavigation: handleMeetingNavigation,
    onDisposisiNavigation: handleDisposisiNavigation
  });

  // User handlers
  const {
    handleAddUser,
    handleEditUser,
    handleDeleteUser,
    handleUploadProfilePhoto,
    handleRemoveProfilePhoto,
    handleUserCardClick
  } = useUserHandlers({
    currentUser,
    allUsers,
    setAllUsers,
    setCurrentUser,
    fetchAllData,
    showNotification,
    hideNotification,
    setActiveTab,
    setFilters
  });

  // Task handlers
  const {
    checkEditPermission,
    checkDeletePermission,
    logTaskActivity,
    handleDragStart,
    handleDragOver,
    handleDrop,
    handleSaveTask,
    handleSaveMultipleTasks,
    handleDeleteTask,
    handleStatusChangeFromView,
    handleAddComment,
    handleDeleteComment,
    handleTaskClick,
    handleEditClick,
    handleEditFromView,
    // Checklist handlers
    handleAddChecklistItem,
    handleToggleChecklistItem,
    handleRemoveChecklistItem,
    handleUpdateChecklistItem
  } = useTaskHandlers({
    currentUser,
    tasks,
    setTasks,
    comments,
    setComments,
    taskActivities,
    setTaskActivities,
    allUsers,
    editingTask,
    setEditingTask,
    viewingTask,
    setViewingTask,
    draggedTaskId,
    setDraggedTaskId,
    setIsModalOpen,
    setIsTaskViewModalOpen,
    setProjectRefreshTrigger,
    showNotification,
    createAssignmentNotification,
    createCommentNotification,
    createMentionNotification,
    meetings,
    setViewingMeeting,
    setIsMeetingViewModalOpen,
    subtasks,
    setSubtasks,
    setHighlightedSubtaskId
  });

  // Project handlers
  const {
    checkProjectEditPermission,
    checkProjectDeletePermission,
    handleSaveProject,
    handleDeleteProject,
    handleEditProject,
    handleCreateProject
  } = useProjectHandlers({
    currentUser,
    projects,
    setProjects,
    editingProject,
    setEditingProject,
    setIsProjectModalOpen,
    setProjectRefreshTrigger,
    showNotification
  });

  // Epic handlers
  const epicHandlers = useEpicHandlers({
    currentUser,
    epics,
    setEpics,
    editingEpic,
    setEditingEpic,
    setIsEpicModalOpen,
    setProjectRefreshTrigger,
    showNotification
  });

  // Subtask handlers
  const subtaskHandlers = useSubtaskHandlers({
    currentUser,
    subtasks,
    setSubtasks,
    tasks,
    setTasks,
    showNotification,
    showConfirm,
    showToast,
    createSubtaskAssignmentNotification
  });

  // Meeting handlers
  const {
    checkMeetingEditPermission,
    checkMeetingDeletePermission,
    handleAddMeeting,
    handleBackToTask,
    handleEditMeeting,
    handleViewMeeting,
    handleEditMeetingFromView,
    handleSaveMeeting,
    handleDeleteMeeting: handleDeleteMeetingOriginal,
    handleDeleteMeetingFromView: handleDeleteMeetingFromViewOriginal,
    handleAddComment: handleAddMeetingComment,
    handleDeleteComment: handleDeleteMeetingComment
  } = useMeetingHandlers({
    currentUser,
    meetings,
    setMeetings,
    meetingInviters,
    setMeetingInviters,
    editingMeeting,
    setEditingMeeting,
    viewingMeeting,
    setViewingMeeting,
    setIsMeetingModalOpen,
    setIsMeetingViewModalOpen,
    setIsMeetingFromTask,
    setIsModalOpen,
    showNotification,
    allUsers,
    createMentionNotification,
    createMeetingNotification,
    fetchMeetings
  });

  // Wrap handleDeleteMeeting to use modal instead of window.confirm
  const handleDeleteMeeting = useCallback(async (meetingId: string) => {
    // Get meeting data and disposisi warning
    const meetingToDelete = meetings.find(m => m.id === meetingId);
    const { getDisposisiForKegiatan, formatDisposisiWarning } = await import('./utils/disposisiCleanup');
    const relatedDisposisi = await getDisposisiForKegiatan(meetingId);
    const warning = formatDisposisiWarning(relatedDisposisi);
    const meetingTitle = meetingToDelete?.title || 'ini';
    const confirmMessage = `Hapus jadwal "${meetingTitle}"? Tindakan ini tidak dapat dibatalkan.${warning}`;

    // Show confirm modal with callback that calls the actual delete
    showConfirm(
      'Hapus Jadwal',
      confirmMessage,
      () => {
        // Call the original handler with skipConfirm callback that always returns true
        handleDeleteMeetingOriginal(meetingId, async () => true);
        hideConfirm();
      },
      'error',
      'Ya, Hapus',
      'Batal'
    );
  }, [meetings, handleDeleteMeetingOriginal, showConfirm, hideConfirm]);

  const handleDeleteMeetingFromView = useCallback(() => {
    if (viewingMeeting) {
      handleDeleteMeeting(viewingMeeting.id);
    }
  }, [viewingMeeting, handleDeleteMeeting]);

  // Master data handlers  
  const {
    handleAddJabatan,
    handleDeleteJabatan,
    handleAddSubCategory,
    handleDeleteSubCategory,
    handleAddMasterCategory,
    handleUpdateMasterCategory,
    handleDeleteMasterCategory,
    handleAddMasterSubCategory,
    handleUpdateMasterSubCategory,
    handleDeleteMasterSubCategory
  } = useMasterDataHandlers({
    jabatanList,
    setJabatanList,
    subCategories,
    setSubCategories,
    masterCategories,
    setMasterCategories,
    masterSubCategories,
    setMasterSubCategories,
    categorySubcategoryRelations,
    setCategorySubcategoryRelations
  });

  // Template handlers
  const {
    handleAddTemplate,
    handleDeleteTemplate,
    handleDownloadTemplate
  } = useTemplateHandlers({
    currentUser,
    documentTemplates,
    setDocumentTemplates,
    templateFilePaths,
    setTemplateFilePaths
  });

  // Feedback handlers
  const {
    handleAddFeedback,
    handleUpdateFeedbackStatus,
    handleDeleteFeedback,
    handleVoteFeedback
  } = useFeedbackHandlers({
    currentUser,
    feedbacks,
    setFeedbacks,
    showNotification
  });

  // Misc handlers (christmas, announcement, data inventory, status)
  const {
    handleUpdateChristmasSettings,
    handleCreateAnnouncement,
    handleEditAnnouncement,
    handleSaveAnnouncement,
    handleDeleteAnnouncement,
    handleToggleAnnouncementActive,
    handleAddDataInventory,
    handleUpdateDataInventory,
    handleDeleteDataInventory,
    handleCreateStatus,
    handleSaveStatus,
    handleDeleteStatus
  } = useMiscHandlers({
    currentUser,
    announcements,
    setAnnouncements,
    dataInventory,
    setDataInventory,
    userStatuses,
    setUserStatuses,
    christmasSettings,
    setChristmasSettings,
    editingAnnouncement,
    setEditingAnnouncement,
    setIsAnnouncementModalOpen,
    setIsStatusModalOpen,
    showNotification,
    fetchAllData
  });

  // ProjectOverview and DocumentTemplates helper functions
  const { fetchProjects, fetchProjectTasks, fetchUniqueManagers, updatePinnedLinks } = useProjectHelpers();

  // DocumentTemplates helper - fix templates without file paths
  const fixLegacyTemplates = useCallback(async () => {
    for (const template of documentTemplates) {
      if (!template.filePath && !templateFilePaths[template.id]) {
        try {
          const { data: fileList } = await supabase.storage.from('document-templates').list();
          const matchingFile = fileList?.find(file => file.name.toLowerCase().includes(template.name.toLowerCase()));
          if (matchingFile) {
            await supabase.from('document_templates').update({ file_path: matchingFile.name }).eq('id', template.id);
            setDocumentTemplates(prev => prev.map(t => t.id === template.id ? { ...t, filePath: matchingFile.name } : t));
          }
        } catch (err) {
          console.error('Error fixing legacy template:', err);
        }
      }
    }
  }, [documentTemplates, templateFilePaths, setDocumentTemplates]);

  // ===== HANDLERS NOW IMPORTED FROM HOOKS =====
  // All handlers (handleAddUser, handleSaveTask, handleDeleteMeeting, etc.) 
  // are now provided by the imported hooks above. See:
  // - useUserHandlers: User CRUD + profile photo
  // - useTaskHandlers: Task CRUD + drag/drop + comments
  // - useProjectHandlers: Project CRUD
  // - useMeetingHandlers: Meeting CRUD
  // - useMasterDataHandlers: Jabatan + categories
  // - useTemplateHandlers: Document templates
  // - useFeedbackHandlers: Feedback CRUD + voting
  // - useMiscHandlers: Christmas + announcements + data inventory + status

  // meetingsAsTasks, allTasksWithMeetings, and filteredTasks now come from DataContext

  const isPublicYanti = window.location.pathname === '/yanti' || window.location.pathname === '/yanti/';
  if (isPublicYanti) {
    return (
      <Suspense fallback={
        <div className="h-screen w-screen flex items-center justify-center bg-slate-50">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="animate-spin text-blue-600" size={40} />
            <span className="text-sm text-slate-500">Memuat layanan YANTI...</span>
          </div>
        </div>
      }>
        <YantiPortalPage />
      </Suspense>
    );
  }

  const isPublicAttendance = window.location.pathname === '/hadir';
  if (isPublicAttendance) {
    return (
      <Suspense fallback={
        <div className="h-screen w-screen flex items-center justify-center bg-slate-50">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="animate-spin text-gov-600" size={40} />
            <span className="text-sm text-slate-500">Memuat halaman absensi...</span>
          </div>
        </div>
      }>
        <AttendancePage isPublic={true} />
      </Suspense>
    );
  }

  // Render Public Project View if share token is present in URL
  if (shareToken) {
    return <PublicProjectView shareToken={shareToken} />;
  }

  // Render Public Device Entry Form if query param is present
  const params = new URLSearchParams(window.location.search);
  const isPublicDeviceForm = params.get('form') === 'device' || params.get('device-input') === 'true';
  if (isPublicDeviceForm) {
    return (
      <Suspense fallback={
        <div className="h-screen w-screen flex items-center justify-center bg-slate-900 text-white">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="animate-spin text-indigo-500" size={40} />
            <span className="text-sm text-indigo-300">Memuat formulir...</span>
          </div>
        </div>
      }>
        <PublicDeviceForm />
      </Suspense>
    );
  }

  // --- Loading UI & Login rendering ---
  if (isLoadingAuth) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="animate-spin text-gov-600" size={48} />
      </div>
    );
  }

  // Render Login if not authenticated or profile not loaded
  if (!session || !currentUser) {
    return <LoginPage onLogin={handleLogin} error={authError} />;
  }

  // --- Main App UI ---
  return (
    <div className="min-h-screen bg-slate-50 flex font-sans text-slate-900">

      {/* Mobile Navigation */}
      <MobileNav
        activeTab={activeTab}
        setActiveTab={(tab) => {
          startTransition(() => setActiveTab(tab));
          if (tab !== 'Dokumen') setSuratSubTab('Tasks');
          if (tab !== 'Project') {
            const params = new URLSearchParams(window.location.search);
            if (params.has('projectId')) {
              params.delete('projectId');
              const newRelativePathQuery = window.location.pathname + (params.toString() ? '?' + params.toString() : '');
              window.history.pushState(null, '', newRelativePathQuery);
              window.dispatchEvent(new Event('project-navigated'));
            }
          }
        }}
        currentUser={currentUser}
        onLogout={handleLogout}
        onOpenProfile={() => setIsProfilePhotoModalOpen(true)}
      />

      {/* Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={(tab) => {
          startTransition(() => setActiveTab(tab));
          if (tab !== 'Dokumen') setSuratSubTab('Tasks');
          if (tab !== 'Project') {
            const params = new URLSearchParams(window.location.search);
            if (params.has('projectId')) {
              params.delete('projectId');
              const newRelativePathQuery = window.location.pathname + (params.toString() ? '?' + params.toString() : '');
              window.history.pushState(null, '', newRelativePathQuery);
              window.dispatchEvent(new Event('project-navigated'));
            }
          }
        }}
        currentUser={currentUser}
        users={allUsers}
        onSwitchUser={() => { }} // Disabled for real auth
        onLogout={handleLogout}
      />

      {/* Main Content */}
      <main className={`flex-1 ml-0 flex flex-col h-screen h-[100dvh] w-full min-w-0 overflow-hidden pt-14 pb-16 md:pt-0 md:pb-0 relative transition-all duration-300 ${
        isCollapsed ? 'md:ml-20' : 'md:ml-64'
      }`}>
        {/* Global Loading Overlay for Transitions */}
        {isPending && (
          <div className="absolute inset-0 z-50 bg-white/50 backdrop-blur-sm flex items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <div className="w-8 h-8 border-4 border-gov-200 border-t-gov-600 rounded-full animate-spin"></div>
              <span className="text-sm font-medium text-gov-700">Memuat tampilan...</span>
            </div>
          </div>
        )}

        {/* Top Header / Filter Bar - HIDDEN for special pages */}
        {activeTab !== 'Scrum Board' && activeTab !== 'Dashboard' && activeTab !== 'Dashboard Statistik' && activeTab !== 'Analitik' && activeTab !== 'Project' && activeTab !== 'Master Data' && activeTab !== 'Saran Masukan' && activeTab !== 'Pengumuman' && activeTab !== 'Inventori Data' && activeTab !== 'Inventori BMN' && activeTab !== 'Jadwal Kegiatan' && activeTab !== 'Daftar Surat' && activeTab !== 'Activity Log' && activeTab !== 'Daftar Disposisi' && activeTab !== 'Manajemen Visibility' && activeTab !== 'Riwayat Perubahan' && activeTab !== 'Pelayanan Zoom' && activeTab !== 'Manajemen Modul' && activeTab !== 'Penilaian Arsip' && activeTab !== 'Laporan WFA' && activeTab !== 'Diskusi & Chat' && activeTab !== 'Laporan Absensi' && activeTab !== 'Absensi Saya' && activeTab !== 'Monitoring Capaian' && !['Dashboard Realisasi', 'Monitoring Anggaran', 'Daftar Transaksi', 'Laporan Anggaran', 'Master Anggaran'].includes(activeTab) && (
          <header className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 sm:py-4 z-20 relative">
            <div className="flex flex-col gap-3 sm:gap-4 mb-3 sm:mb-4">
              {/* Title Section */}
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-lg sm:text-2xl font-bold text-slate-800">{activeTab}</h2>
                  <p className="text-xs sm:text-sm text-slate-500 hidden sm:block">Kelola dan pantau aktivitas tim anda.</p>
                </div>

                {/* Notification Icon & Profile Photo */}
                <div className="flex items-center gap-2 sm:gap-3">
                  {currentUser && (
                    <button
                      onClick={() => setIsActiveTasksModalOpen(true)}
                      className="relative p-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-gov-600 rounded-lg transition-all shadow-sm hover:shadow active:scale-95 flex items-center justify-center flex-shrink-0"
                      title="Tugas Aktif Saya"
                    >
                      <ClipboardList size={18} />
                      {currentUserActiveTasksCount > 0 && (
                        <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white ring-2 ring-white">
                          {currentUserActiveTasksCount}
                        </span>
                      )}
                    </button>
                  )}
                  <NotificationIcon
                    notifications={notifications}
                    onMarkAllAsRead={markAllAsRead}
                    onNotificationClick={handleNotificationClick}
                    onDeleteNotification={deleteNotification}
                    onDismissAll={dismissAllNotifications}
                  />
                  {currentUser && (
                    <div className="hidden md:block">
                      <UserAvatar
                        name={currentUser.name}
                        profilePhoto={currentUser.profilePhoto}
                        size="md"
                        onClick={() => setIsProfilePhotoModalOpen(true)}
                        showEditHint
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Buttons Row - All buttons in horizontal alignment */}
              <div className="flex items-center justify-between gap-2 sm:gap-4">
                <div className="flex items-center gap-2 sm:gap-3">
                  {/* Division Filter */}
                  <DivisionFilter compact />

                  {/* View Switcher */}
                  {!(activeTab === 'Dokumen' && suratSubTab === 'Templates') && (
                    <div className="flex bg-slate-100 p-0.5 sm:p-1 rounded-lg">
                      <button
                        onClick={() => startTransition(() => setViewMode('Board'))}
                        className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 rounded-md text-xs sm:text-sm font-medium transition-all ${viewMode === 'Board' ? 'bg-white text-gov-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        <Layout size={14} /> <span className="hidden sm:inline">Board</span>
                      </button>
                      <button
                        onClick={() => startTransition(() => setViewMode('Timeline'))}
                        className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 rounded-md text-xs sm:text-sm font-medium transition-all ${viewMode === 'Timeline' ? 'bg-white text-gov-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        <CalendarRange size={14} /> <span className="hidden sm:inline">Timeline</span>
                      </button>
                    </div>
                  )}

                  {/* Dokumen Sub-Nav */}
                  {activeTab === 'Dokumen' && (
                    <div className="flex bg-slate-100 p-0.5 sm:p-1 rounded-lg">
                      <button
                        onClick={() => startTransition(() => setSuratSubTab('Tasks'))}
                        className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-4 py-1 sm:py-2 rounded-md text-xs sm:text-sm font-medium transition-all ${suratSubTab === 'Tasks' ? 'bg-white text-gov-700 shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        <ListTodo size={14} /> <span className="hidden sm:inline">Daftar Surat/Task</span><span className="sm:hidden">Task</span>
                      </button>
                      <button
                        onClick={() => startTransition(() => setSuratSubTab('Templates'))}
                        className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-4 py-1 sm:py-2 rounded-md text-xs sm:text-sm font-medium transition-all ${suratSubTab === 'Templates' ? 'bg-white text-gov-700 shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        <FileText size={14} /> <span className="hidden sm:inline">Template Dokumen</span><span className="sm:hidden">Template</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Action Buttons - Only show "Tambah Task" for non-project tabs */}
                {!(activeTab === 'Dokumen' && suratSubTab === 'Templates') && (
                  <div className="flex gap-2">
                    {/* Export Button - Show on Semua Task view */}
                    {activeTab === 'Semua Task' && (
                      <button
                        onClick={() => setIsExportModalOpen(true)}
                        className="flex items-center gap-1 sm:gap-2 bg-emerald-600 text-white px-2 sm:px-4 py-2 sm:py-2.5 rounded-lg font-semibold hover:bg-emerald-700 hover:shadow-lg hover:shadow-emerald-200 transition-all transform active:scale-95 text-xs sm:text-sm"
                        title="Export Task"
                      >
                        <Download size={14} />
                        <span className="hidden sm:inline">Export</span>
                      </button>
                    )}
                    <button
                      onClick={openNewTaskModal}
                      className="flex items-center gap-1 sm:gap-2 bg-gov-600 text-white px-2 sm:px-4 py-2 sm:py-2.5 rounded-lg font-semibold hover:bg-gov-700 hover:shadow-lg hover:shadow-gov-200 transition-all transform active:scale-95 text-xs sm:text-sm"
                    >
                      <Plus size={14} />
                      <span className="hidden sm:inline">Tambah Task</span>
                      <span className="sm:hidden">Task</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Filter Bar */}
            {!(activeTab === 'Dokumen' && suratSubTab === 'Templates') && (
              <div className="flex flex-col gap-2 sm:gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="text"
                    placeholder="Cari task..."
                    value={filters.search}
                    onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gov-300 focus:bg-white transition-all"
                  />
                </div>

                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar items-center">
                  {/* CATEGORY FILTER - hanya tampil di halaman "Semua Task" */}
                  {/* CATEGORY FILTER - hanya tampil di halaman "Semua Task" */}
                  {activeTab === 'Semua Task' ? (
                    <SearchableSelect
                      options={Object.values(Category).map(c => ({ value: c, label: c }))}
                      value={filters.category === 'All' ? '' : filters.category}
                      onChange={(val) => setFilters(prev => ({ ...prev, category: (val || 'All') as Category | 'All' }))}
                      placeholder="Kategori"
                      emptyOption="Semua Kategori"
                      className="min-w-[100px]"
                    />
                  ) : null}

                  <SearchableSelect
                    options={projects.map(p => ({ value: p.id, label: p.name }))}
                    value={filters.projectId === 'All' ? '' : filters.projectId}
                    onChange={(val) => setFilters(prev => ({ ...prev, projectId: val || 'All', epicId: 'All' }))}
                    placeholder="Project"
                    emptyOption="Semua Project"
                    className="min-w-[120px]"
                  />

                  {/* Epic Filter - only show when a project is selected */}
                  {filters.projectId !== 'All' && (
                    <SearchableSelect
                      options={getEpicsByProject(filters.projectId).map(e => ({ value: e.id, label: e.name }))}
                      value={filters.epicId === 'All' ? '' : filters.epicId}
                      onChange={(val) => setFilters(prev => ({ ...prev, epicId: val || 'All' }))}
                      placeholder="Epic"
                      emptyOption="Semua Epic"
                      className="min-w-[100px]"
                    />
                  )}

                  <SearchableSelect
                    options={allUniquePics
                      .filter(pic => selectedDivisi === 'All' || isInSelectedDivisi(pic))
                      .map(pic => ({ value: pic, label: pic }))}
                    value={filters.pic === 'All' ? '' : filters.pic}
                    onChange={(val) => setFilters(prev => ({ ...prev, pic: val || 'All' }))}
                    placeholder="PIC"
                    emptyOption="Semua PIC"
                    className="min-w-[100px]"
                  />

                  <SearchableSelect
                    options={Object.values(Priority).map(p => ({ value: p, label: p }))}
                    value={filters.priority === 'All' ? '' : filters.priority}
                    onChange={(val) => setFilters(prev => ({ ...prev, priority: (val || 'All') as Priority | 'All' }))}
                    placeholder="Prioritas"
                    emptyOption="Semua Prioritas"
                    className="min-w-[100px]"
                  />

                  <SearchableSelect
                    options={[
                      { value: 'updated', label: 'Terbaru' },
                      { value: 'priority', label: 'Prioritas' },
                      { value: 'deadline', label: 'Tenggat Waktu' },
                      { value: 'title', label: 'Abjad (A-Z)' }
                    ]}
                    value={filters.sortBy || 'updated'}
                    onChange={(val) => setFilters(prev => ({ ...prev, sortBy: (val || 'updated') as any }))}
                    placeholder="Urutan"
                    emptyOption="Urut: Terbaru"
                    className="min-w-[140px]"
                  />
                </div>
              </div>
            )}
          </header>
        )}
        {/* Content Area */}
        {activeTab === 'Dashboard' ? (
          <Suspense fallback={<PageLoader />}>
            <Dashboard
              tasks={divisionFilteredTasks}
              users={divisionFilteredUsers}
              userStatuses={userStatuses}
              onCreateStatus={handleCreateStatus}
              onDeleteStatus={handleDeleteStatus}
              currentUser={currentUser}
              onUserCardClick={handleUserCardClick}
              christmasSettings={christmasSettings}
              onUpdateChristmasSettings={handleUpdateChristmasSettings}
              notifications={notifications}
              onMarkAllAsRead={markAllAsRead}
              onNotificationClick={handleNotificationClick}
              onDeleteNotification={deleteNotification}
              onDismissAll={dismissAllNotifications}
              announcements={divisionFilteredAnnouncements}
            />
          </Suspense>
        ) : activeTab === 'Project' ? (
          <Suspense fallback={<PageLoader />}>
            <ProjectOverview
            onTaskClick={handleTaskClick}
            onEditProject={(project) => {
              // Set editing project and open modal
              setEditingProject(project);
              setIsProjectModalOpen(true);
            }}
            onDeleteProject={async (projectId) => {
              // Check if project has tasks
              const projectTasks = tasks.filter(t => t.projectId === projectId);
              if (projectTasks.length > 0) {
                showNotification(
                  'Tidak Dapat Menghapus Project',
                  `Project ini masih memiliki ${projectTasks.length} task aktif.Hapus atau pindahkan task terlebih dahulu sebelum menghapus project.`,
                  'warning'
                );
                return;
              }

              // Find project name for confirmation
              const project = projects.find(p => p.id === projectId);
              const projectName = project?.name || 'Project';

              // Show confirmation modal
              showConfirm(
                'Hapus Project',
                `Apakah Anda yakin ingin menghapus project "${projectName}" ?\n\nTindakan ini tidak dapat dibatalkan.`,
                async () => {
                  try {
                    const { error } = await supabase.from('projects').delete().eq('id', projectId);
                    if (!error) {
                      setProjects(prev => prev.filter(p => p.id !== projectId));
                      setProjectRefreshTrigger(prev => prev + 1); // Trigger refresh
                      showNotification('Project Berhasil Dihapus!', `Project "${projectName}" berhasil dihapus.`, 'success');
                    } else {
                      showNotification('Gagal Hapus Project', error.message || 'Terjadi kesalahan saat menghapus project.', 'error');
                    }
                  } catch (error: any) {
                    showNotification('Kesalahan Tidak Terduga', `Terjadi kesalahan: ${error.message} `, 'error');
                  }
                },
                'error',
                'Hapus',
                'Batal'
              );
            }}
            onCreateProject={() => {
              setEditingProject(null);
              setIsProjectModalOpen(true);
            }}
            canManageProjects={currentUser?.role === 'Super Admin' || currentUser?.role === 'Atasan'}
            currentUserName={currentUser?.name}
            refreshTrigger={projectRefreshTrigger}
            fetchProjects={fetchProjects}
            fetchProjectTasks={fetchProjectTasks}
            fetchUniqueManagers={fetchUniqueManagers}
            onUpdatePinnedLinks={updatePinnedLinks}
            users={allUsers}
            meetings={meetings}
            allTasks={tasks}
            epics={epics}
            getEpicsByProject={getEpicsByProject}
            getEpicProgress={getEpicProgress}
            onEpicClick={(epic) => {
              setViewingEpic(epic);
              setIsEpicViewModalOpen(true);
            }}
            onCreateEpic={(projectId) => {
              setDefaultEpicProjectId(projectId || null);
              epicHandlers.handleCreateEpic(projectId);
            }}
            onEditEpic={epicHandlers.handleEditEpic}
            onDeleteEpic={epicHandlers.handleDeleteEpic}
          />
          </Suspense>
        ) : activeTab === 'Scrum Board' ? (
          <Suspense fallback={<PageLoader />}>
            <ScrumBoard />
          </Suspense>
        ) : activeTab === 'Saran Masukan' ? (
          <Suspense fallback={<PageLoader />}>
            <WallOfFeedback
            feedbacks={feedbacks || []}
            currentUser={currentUser}
            onAddFeedback={handleAddFeedback}
            onVote={handleVoteFeedback}
            onDeleteFeedback={handleDeleteFeedback}
            onUpdateStatus={handleUpdateFeedbackStatus}
          />
          </Suspense>
        ) : activeTab === 'Pengumuman' ? (
          <div className="p-6 h-full overflow-y-auto bg-slate-50">
            <Suspense fallback={<PageLoader />}>
              <AnnouncementManager
              announcements={divisionFilteredAnnouncements}
              onCreateAnnouncement={handleCreateAnnouncement}
              onEditAnnouncement={handleEditAnnouncement}
              onDeleteAnnouncement={handleDeleteAnnouncement}
              onToggleActive={handleToggleAnnouncementActive}
              currentUser={currentUser}
            />
            </Suspense>
          </div>
        ) : activeTab === 'Jadwal Kegiatan' ? (
          <Suspense fallback={<PageLoader />}>
            <MeetingCalendar
            meetings={meetings}
            users={taskAssignableUsers}
            projects={projects}
            currentUser={currentUser}
            onAddMeeting={() => handleAddMeeting(false)}
            onViewMeeting={handleViewMeeting}
          />
          </Suspense>
        ) : activeTab === 'Daftar Surat' ? (
          <Suspense fallback={<PageLoader />}>
            <SuratListView
              currentUser={currentUser}
              showNotification={showNotification}
            />
          </Suspense>
        ) : activeTab === 'Daftar Disposisi' ? (
          <Suspense fallback={<PageLoader />}>
            <DisposisiListView
              currentUser={currentUser}
              showNotification={showNotification}
            />
          </Suspense>
        ) : activeTab === 'Dashboard Statistik' ? (
          <Suspense fallback={<PageLoader />}>
            <SuratDisposisiDashboard
              currentUser={currentUser}
              showNotification={showNotification}
            />
          </Suspense>
        ) : activeTab === 'Monitoring Capaian' ? (
          <Suspense fallback={<PageLoader />}>
            <MonitoringCapaianPage
              currentUser={currentUser}
              showNotification={showNotification}
            />
          </Suspense>
        ) : ['Dashboard Realisasi', 'Monitoring Anggaran', 'Daftar Transaksi', 'Laporan Anggaran', 'Master Anggaran'].includes(activeTab) ? (
          <Suspense fallback={<PageLoader />}>
            <BudgetRealizationPage
              activeTab={activeTab}
              currentUser={currentUser}
              showNotification={showNotification}
            />
          </Suspense>
        ) : activeTab === 'Inventori Data' ? (
          <Suspense fallback={<PageLoader />}>
            <DataInventory
              items={dataInventory}
              currentUser={currentUser}
              onAddItem={handleAddDataInventory}
              onUpdateItem={handleUpdateDataInventory}
              onDeleteItem={handleDeleteDataInventory}
            />
          </Suspense>
        ) : activeTab === 'Inventori BMN' ? (
          <Suspense fallback={<PageLoader />}>
            <InventoriBMNPage />
          </Suspense>
        ) : activeTab === 'Activity Log' ? (
          <Suspense fallback={<PageLoader />}>
            <ActivityLogPage
              currentUser={currentUser}
              users={allUsers}
              projects={projects}
            />
          </Suspense>
        ) : activeTab === 'Analitik' ? (
          <Suspense fallback={<PageLoader />}>
            <AnalitikPage />
          </Suspense>
        ) : activeTab === 'Manajemen Visibility' ? (
          <Suspense fallback={<PageLoader />}>
            <SatkerVisibilityManagement />
          </Suspense>
        ) : activeTab === 'Riwayat Perubahan' ? (
          <Suspense fallback={<PageLoader />}>
            <VisibilityAuditTrail />
          </Suspense>
        ) : activeTab === 'Pelayanan Zoom' ? (
          <Suspense fallback={<PageLoader />}>
            <PelayananZoomPage showNotification={showNotification} />
          </Suspense>
        ) : activeTab === 'Penilaian Arsip' ? (
          <Suspense fallback={<PageLoader />}>
            <PenilaianArsipPage />
          </Suspense>
        ) : activeTab === 'Laporan WFA' ? (
          <Suspense fallback={<PageLoader />}>
            <WfaLaporanPage currentUser={currentUser} showNotification={showNotification} />
          </Suspense>
        ) : activeTab === 'Laporan Absensi' ? (
          <Suspense fallback={<PageLoader />}>
            <AttendancePage isPublic={false} currentUser={currentUser} showNotification={showNotification} />
          </Suspense>
        ) : activeTab === 'Absensi Saya' ? (
          <Suspense fallback={<PageLoader />}>
            <UserAttendancePage currentUser={currentUser} showNotification={showNotification} />
          </Suspense>
        ) : activeTab === 'Manajemen Modul' ? (
          <Suspense fallback={<PageLoader />}>
            <ModuleVisibilityManagement />
          </Suspense>
        ) : activeTab === 'Master Data' ? (
          <Suspense fallback={<PageLoader />}>
            <UserManagement
            users={allUsers}
            currentUser={currentUser}
            onAddUser={handleAddUser}
            onEditUser={handleEditUser}
            onDeleteUser={handleDeleteUser}
            jabatanList={jabatanList}
            onAddJabatan={handleAddJabatan}
            onDeleteJabatan={handleDeleteJabatan}
            subCategories={subCategories}
            onAddSubCategory={handleAddSubCategory}
            onDeleteSubCategory={handleDeleteSubCategory}
            masterCategories={masterCategories}
            masterSubCategories={masterSubCategories}
            categorySubcategoryRelations={categorySubcategoryRelations}
            onAddMasterCategory={handleAddMasterCategory}
            onUpdateMasterCategory={handleUpdateMasterCategory}
            onDeleteMasterCategory={handleDeleteMasterCategory}
            onAddMasterSubCategory={handleAddMasterSubCategory}
            onUpdateMasterSubCategory={handleUpdateMasterSubCategory}
            onDeleteMasterSubCategory={handleDeleteMasterSubCategory}
          />
          </Suspense>
        ) : activeTab === 'Dokumen' && suratSubTab === 'Templates' ? (
          <Suspense fallback={<PageLoader />}>
            <DocumentTemplates
            templates={documentTemplates}
            currentUser={currentUser}
            onAddTemplate={handleAddTemplate}
            onDeleteTemplate={handleDeleteTemplate}
            onDownloadTemplate={handleDownloadTemplate}
            onFixLegacyTemplates={fixLegacyTemplates}
          />
          </Suspense>
        ) : activeTab === 'Diskusi & Chat' ? (
          <Suspense fallback={<PageLoader />}>
            <ChatPage
              currentUser={currentUser}
              allUsers={allUsers}
              projects={projects}
              tasks={tasks}
              meetings={meetings}
              onTaskClick={handleTaskClick}
              onViewMeeting={handleViewMeeting}
              onViewProject={(project) => {
                const params = new URLSearchParams(window.location.search);
                params.set('projectId', project.id);
                window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
                window.dispatchEvent(new Event('project-navigated'));
                startTransition(() => setActiveTab('Project'));
              }}
              showNotification={showNotification}
            />
          </Suspense>
        ) : (
          <div className="flex-1 overflow-x-auto overflow-y-hidden bg-slate-50 p-3 sm:p-6">

            {/* Board View */}
            {viewMode === 'Board' ? (
              <div className="flex h-full gap-3 sm:gap-6 min-w-[900px] sm:min-w-[1200px]">
                {columns.map(status => (
                  <KanbanColumn
                    key={status}
                    status={status}
                    tasks={filteredTasks.filter(t => {
                      if (status === Status.Review) {
                        return t.status === Status.Review || t.status === Status.DeployDev || t.status === Status.TestingVAPT;
                      }
                      return t.status === status;
                    })}
                    projects={projects}
                    users={allUsers}
                    allTasks={tasks}
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onDragStart={handleDragStart}
                    onTaskClick={handleTaskClick}
                    onTaskShare={openTaskShare}
                    checkEditPermission={checkEditPermission}
                    sortBy={filters.sortBy || 'updated'}
                  />
                ))}
              </div>
            ) : (
              <TimelineView
                tasks={filteredTasks}
                projects={projects}
                users={taskAssignableUsers}
                categories={masterCategories}
                subCategories={masterSubCategories}
                onTaskClick={handleTaskClick}
                epics={epics}
                epicFilter={filters.epicId}
                projectFilter={filters.projectId}
              />
            )}
          </div>
        )}

      </main>

      {/* All Modals - extracted to ModalsContainer */}
      <ModalsContainer
        currentUser={currentUser}
        // Task View Modal
        isTaskViewModalOpen={isTaskViewModalOpen}
        setIsTaskViewModalOpen={setIsTaskViewModalOpen}
        viewingTask={viewingTask}
        setViewingTask={setViewingTask}
        checkEditPermission={checkEditPermission}
        handleEditFromView={handleEditFromView}
        comments={comments}
        taskActivities={taskActivities}
        handleAddComment={handleAddComment}
        handleDeleteComment={handleDeleteComment}
        handleStatusChangeFromView={handleStatusChangeFromView}
        // Checklist handlers
        handleAddChecklistItem={handleAddChecklistItem}
        handleToggleChecklistItem={handleToggleChecklistItem}
        handleRemoveChecklistItem={handleRemoveChecklistItem}
        handleUpdateChecklistItem={handleUpdateChecklistItem}
        // Subtasks
        subtasks={subtasks}
        subtaskHandlers={subtaskHandlers}
        highlightedSubtaskId={highlightedSubtaskId}
        setHighlightedSubtaskId={setHighlightedSubtaskId}
        // Add Task Modal
        isModalOpen={isModalOpen}
        setIsModalOpen={setIsModalOpen}
        editingTask={editingTask}
        setEditingTask={setEditingTask}
        handleSaveTask={handleSaveTask}
        handleSaveMultipleTasks={handleSaveMultipleTasks}
        handleDeleteTask={handleDeleteTask}
        checkDeletePermission={checkDeletePermission}
        handleAddMeeting={handleAddMeeting}
        // Common data
        projects={projects}
        taskAssignableUsers={taskAssignableUsers}
        allUsers={allUsers}
        subCategories={subCategories}
        masterCategories={masterCategories}
        masterSubCategories={masterSubCategories}
        categorySubcategoryRelations={categorySubcategoryRelations}
        allTasks={allTasksWithMeetings}
        epics={epics}
        // Epic Modal
        isEpicModalOpen={isEpicModalOpen}
        setIsEpicModalOpen={setIsEpicModalOpen}
        editingEpic={editingEpic}
        setEditingEpic={setEditingEpic}
        defaultEpicProjectId={defaultEpicProjectId}
        handleSaveEpic={epicHandlers.handleSaveEpic}
        handleDeleteEpic={epicHandlers.handleDeleteEpic}
        // Epic View Modal
        isEpicViewModalOpen={isEpicViewModalOpen}
        setIsEpicViewModalOpen={setIsEpicViewModalOpen}
        viewingEpic={viewingEpic}
        setViewingEpic={setViewingEpic}
        onViewKanbanForEpic={() => {
          if (viewingEpic) {
            setIsEpicViewModalOpen(false);
            startTransition(() => {
              setActiveTab('Semua Task');
              setFilters(prev => ({
                ...prev,
                projectId: viewingEpic.projectId,
                epicId: viewingEpic.id,
                category: 'All',
                pic: 'All',
                priority: 'All'
              }));
            });
          }
        }}
        // Project Modal
        isProjectModalOpen={isProjectModalOpen}
        setIsProjectModalOpen={setIsProjectModalOpen}
        editingProject={editingProject}
        setEditingProject={setEditingProject}
        handleSaveProject={handleSaveProject}
        // Status Modal
        isStatusModalOpen={isStatusModalOpen}
        setIsStatusModalOpen={setIsStatusModalOpen}
        handleSaveStatus={handleSaveStatus}
        // Profile Photo Modal
        isProfilePhotoModalOpen={isProfilePhotoModalOpen}
        setIsProfilePhotoModalOpen={setIsProfilePhotoModalOpen}
        handleUploadProfilePhoto={handleUploadProfilePhoto}
        handleRemoveProfilePhoto={handleRemoveProfilePhoto}
        // Notification Modal
        notificationModal={notificationModal}
        hideNotification={hideNotification}
        // Confirm Modal
        confirmModal={confirmModal}
        hideConfirm={hideConfirm}
        // Announcement Modal
        isAnnouncementModalOpen={isAnnouncementModalOpen}
        setIsAnnouncementModalOpen={setIsAnnouncementModalOpen}
        editingAnnouncement={editingAnnouncement}
        setEditingAnnouncement={setEditingAnnouncement}
        handleSaveAnnouncement={handleSaveAnnouncement}
        // Task Share Modal
        shareState={shareState}
        closeShare={closeShare}
        // Meeting View Modal
        isMeetingViewModalOpen={isMeetingViewModalOpen}
        setIsMeetingViewModalOpen={setIsMeetingViewModalOpen}
        viewingMeeting={viewingMeeting}
        setViewingMeeting={setViewingMeeting}
        checkMeetingEditPermission={checkMeetingEditPermission}
        checkMeetingDeletePermission={checkMeetingDeletePermission}
        handleEditMeetingFromView={handleEditMeetingFromView}
        handleDeleteMeetingFromView={handleDeleteMeetingFromView}
        handleAddMeetingComment={(mId, c) => handleAddMeetingComment(mId, c, allUsers, createMentionNotification, createCommentNotification)}
        handleDeleteMeetingComment={handleDeleteMeetingComment}
        // Meeting Edit Modal
        isMeetingModalOpen={isMeetingModalOpen}
        setIsMeetingModalOpen={setIsMeetingModalOpen}
        editingMeeting={editingMeeting}
        setEditingMeeting={setEditingMeeting}
        isMeetingFromTask={isMeetingFromTask}
        setIsMeetingFromTask={setIsMeetingFromTask}
        handleSaveMeeting={handleSaveMeeting}
        handleDeleteMeeting={handleDeleteMeeting}
        meetingInviters={meetingInviters}
        meetings={meetings}
        handleBackToTask={handleBackToTask}
        // Task Export Modal
        isExportModalOpen={isExportModalOpen}
        setIsExportModalOpen={setIsExportModalOpen}
      />
    </div >
  );
};

// Export AppContent component - to be used within providers from App.tsx
export default AppContent;