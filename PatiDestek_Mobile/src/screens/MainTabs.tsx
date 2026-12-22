import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Avatar from "../components/Avatar";
import { sectionIcon } from "../components/SectionIcon";
import { LoadState } from "../components/ui";
import { apiRequest } from "../services/api";
import { createStyles, paletteFor, ThemeProvider } from "../theme";
import type { CurrentUser, Navigate, Permissions, RouteName } from "../types";
import { roleLabels } from "../utils/labels";
import { useLoad } from "../utils/useLoad";
import CampaignManagementScreen from "./admin/CampaignManagementScreen";
import EmergencyManagementScreen from "./admin/EmergencyManagementScreen";
import ManagementScreen from "./admin/ManagementScreen";
import PointManagementScreen from "./admin/PointManagementScreen";
import ReportsScreen from "./admin/ReportsScreen";
import StatsScreen from "./admin/StatsScreen";
import SupportRequestsScreen from "./admin/SupportRequestsScreen";
import UserDetailScreen from "./admin/UserDetailScreen";
import AccountScreen from "./AccountScreen";
import CreatePointScreen from "./CreatePointScreen";
import EmergencyDetailScreen from "./emergency/EmergencyDetailScreen";
import EmergencyFormScreen from "./emergency/EmergencyFormScreen";
import EmergencyScreen from "./emergency/EmergencyScreen";
import FeedingMapScreen from "./FeedingMapScreen";
import HomeScreen from "./HomeScreen";
import ModeratorPermissionsScreen from "./ModeratorPermissionsScreen";
import NotificationsScreen from "./NotificationsScreen";
import ProfileScreen from "./ProfileScreen";
import RewardsScreen from "./RewardsScreen";
import SupportScreen from "./support/SupportScreen";
import CampaignScreen from "./tasks/CampaignScreen";
import MyTasksScreen from "./tasks/MyTasksScreen";
import TaskFormScreen from "./tasks/TaskFormScreen";
import TaskManagementScreen from "./tasks/TaskManagementScreen";
import UserManagementScreen from "./UserManagementScreen";

type Route = { name: RouteName; id?: number };
type Summary = { unread: number; latest: { id: number; title: string; message: string } | null };

const HOME: Route[] = [{ name: "home" }];
const MAX_HISTORY = 30;
const IS_WEB = Platform.OS === "web";
const tabs: { id: RouteName; label: string }[] = [
  { id: "home", label: "Ana Sayfa" },
  { id: "map", label: "Harita" },
  { id: "tasks", label: "Görevler" },
  { id: "notifications", label: "Bildirim" },
  { id: "profile", label: "Profil" },
];
const managementTab = { id: "management" as RouteName, label: "Yönetim" };

type Access = Pick<CurrentUser, "role" | "trust_level" | "is_verified" | "avatar" | "full_name"> & { permissions: Permissions };

export default function MainTabs({ user: account, onLogout, onVerify, onDeleted }: {
  user: CurrentUser; onLogout: () => void; onVerify: () => void; onDeleted: () => void;
}) {
  const insets = useSafeAreaInsets();
  // Sayfa yenilendiğinde kullanıcı aynı ekranda kalır.
  const [stack, setStack] = useState<Route[]>(() => (IS_WEB && window.history.state?.stack) || HOME);
  const access = useLoad<Access>(() => apiRequest("/users/me/permissions"), []);

  const route = stack[stack.length - 1];
  const stackRef = useRef(stack);
  stackRef.current = stack;

  const navigate: Navigate = useCallback((name, params, options) => {
    const current = stackRef.current;
    const top = current[current.length - 1];
    if (top.name === name && top.id === params?.id) return;
    const next = name === "home" ? HOME : [...(options?.replace ? current.slice(0, -1) : current), { name, id: params?.id }].slice(-MAX_HISTORY);
    stackRef.current = next;
    setStack(next);
    // Web'de tarayıcının geri ve ileri tuşları da uygulama içinde gezinir.
    if (IS_WEB) window.history[options?.replace ? "replaceState" : "pushState"]({ stack: next }, "");
  }, []);

  const goBack = useCallback(() => {
    if (IS_WEB) window.history.back();
    else setStack((current) => (current.length > 1 ? current.slice(0, -1) : current));
  }, []);

  useEffect(() => {
    if (IS_WEB) {
      window.history.replaceState({ stack: stackRef.current }, "");
      const onPop = (event: PopStateEvent) => setStack(event.state?.stack ?? HOME);
      window.addEventListener("popstate", onPop);
      return () => window.removeEventListener("popstate", onPop);
    }
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stackRef.current.length <= 1) return false;
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [goBack]);

  // Rol ve izinler oturum açıkken de değişebilir; bu iki ekrana gelindiğinde yenilenir.
  const firstRoute = useRef(true);
  useEffect(() => {
    if (firstRoute.current) firstRoute.current = false;
    else if (route.name === "home" || route.name === "management") access.reload();
  }, [route, access.reload]);

  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<Summary["latest"]>(null);
  const lastSeen = useRef<number | null>(null);
  const checkNotifications = useCallback(async () => {
    try {
      const summary = await apiRequest<Summary>("/notifications/summary");
      setUnread(summary.unread);
      const latest = summary.latest?.id ?? 0;
      if (lastSeen.current !== null && latest > lastSeen.current) setToast(summary.latest);
      lastSeen.current = Math.max(lastSeen.current ?? 0, latest);
    } catch {
      // Bağlantı yoksa bir sonraki denemede güncellenir.
    }
  }, []);

  useEffect(() => {
    checkNotifications();
    const timer = setInterval(checkNotifications, 15000);
    return () => clearInterval(timer);
  }, [checkNotifications, route]);

  useEffect(() => {
    if (route.name === "notifications") setToast(null);
  }, [route]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const colors = paletteFor(route.name);
  const styles = useStyles(colors);

  if (!access.data) {
    return (
      <View style={[styles.container, styles.center]}>
        <LoadState loading={access.loading} error={access.error} onRetry={access.reload} />
        {access.error ? <Pressable onPress={onLogout}><Text style={styles.logout}>Çıkış Yap</Text></Pressable> : null}
      </View>
    );
  }

  const { permissions, ...current } = access.data;
  const user: CurrentUser = { ...account, ...current };
  const isStaff = user.role !== "volunteer";
  const visibleTabs = isStaff ? [...tabs, managementTab] : tabs;
  const activeTab = [...stack].reverse().find((r) => visibleTabs.some((t) => t.id === r.name))?.name;

  const screens: Record<RouteName, () => React.ReactNode> = {
    home: () => (
      <ScrollView>
        <HomeScreen user={user} permissions={permissions} isStaff={isStaff} navigate={navigate} onVerify={onVerify} />
      </ScrollView>
    ),
    map: () => <FeedingMapScreen selectedId={route.id} navigate={navigate} onBack={() => (stack.length > 1 && stack[stack.length - 2].name === "map" ? goBack() : navigate("map", undefined, { replace: true }))} />,
    tasks: () => <MyTasksScreen permissions={permissions} navigate={navigate} />,
    profile: () => <ProfileScreen user={user} navigate={navigate} onLogout={onLogout} onAvatarChange={access.reload} />,
    management: () => <ManagementScreen role={user.role} permissions={permissions} navigate={navigate} />,
    createPoint: () => <CreatePointScreen key={route.id} editId={route.id} onCreated={() => navigate("map", route.id ? { id: route.id } : undefined, { replace: true })} />,
    createTask: () => <TaskFormScreen draftId={route.id} user={user} permissions={permissions} navigate={navigate} />,
    manageTasks: () => <TaskManagementScreen userId={user.id} permissions={permissions} navigate={navigate} />,
    users: () => <UserManagementScreen permissions={permissions} navigate={navigate} />,
    userDetail: () => <UserDetailScreen id={route.id!} me={user} permissions={permissions} />,
    reports: () => <ReportsScreen permissions={permissions} navigate={navigate} />,
    managePoints: () => <PointManagementScreen />,
    stats: () => <StatsScreen />,
    permissions: () => <ModeratorPermissionsScreen />,
    notifications: () => <NotificationsScreen navigate={navigate} onRead={checkNotifications} />,
    emergency: () => <EmergencyScreen user={user} navigate={navigate} />,
    emergencyForm: () => <EmergencyFormScreen navigate={navigate} />,
    emergencyDetail: () => <EmergencyDetailScreen key={route.id} id={route.id!} user={user} permissions={permissions} />,
    manageEmergencies: () => <EmergencyManagementScreen navigate={navigate} />,
    campaign: () => <CampaignScreen key={route.id} id={route.id!} navigate={navigate} />,
    manageCampaigns: () => <CampaignManagementScreen navigate={navigate} />,
    rewards: () => <RewardsScreen />,
    support: () => <SupportScreen key={route.id} showMessages={!!route.id} />,
    manageSupport: () => <SupportRequestsScreen />,
    account: () => <AccountScreen user={user} onChanged={access.reload} onDeleted={onDeleted} />,
  };

  return (
    <ThemeProvider value={colors}>
    <View style={styles.container}>
      <View style={[styles.frame, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          {stack.length > 1 ? (
            <Pressable onPress={goBack} style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel="Geri">
              <Text style={styles.backText}>‹ Geri</Text>
            </Pressable>
          ) : null}
          <Text style={styles.brand}>🐾 PatiDestek</Text>
          <Text style={styles.tagline} numberOfLines={1}>{isStaff ? roleLabels[user.role] : stack.length > 1 ? "" : "Birlikte daha güçlüyüz"}</Text>
          <Pressable onPress={() => navigate("profile")} accessibilityRole="button" accessibilityLabel="Profilim"><Avatar name={user.avatar} size={36} /></Pressable>
        </View>
        {toast && route.name !== "notifications" ? (
          <Pressable style={styles.toast} accessibilityRole="alert" onPress={() => { setToast(null); navigate("notifications"); }}>
            <Text style={styles.toastTitle}>{toast.title}</Text>
            <Text style={styles.toastText} numberOfLines={2}>{toast.message}</Text>
          </Pressable>
        ) : null}
        <View style={[styles.glow, styles.glowTop]} pointerEvents="none" />
        <View style={[styles.glow, styles.glowBottom]} pointerEvents="none" />
        <KeyboardAvoidingView style={styles.body} behavior="padding" enabled={Platform.OS !== "web"}>
          {screens[route.name]()}
        </KeyboardAvoidingView>
        <View style={[styles.tabBar, { paddingBottom: 8 + insets.bottom }]} accessibilityRole="tablist">
          {visibleTabs.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <Pressable key={tab.id} style={styles.tab} onPress={() => navigate(tab.id)}
                accessibilityRole="tab" accessibilityState={{ selected: active }}>
                <View>
                  <View style={[styles.tabPill, active && { backgroundColor: colors.raised }]}>
                    <Text style={styles.tabIcon}>{sectionIcon(tab.id)}</Text>
                  </View>
                  {tab.id === "notifications" && unread ? (
                    <View style={styles.count} accessibilityLabel={`${unread} okunmamış bildirim`}><Text style={styles.countText}>{unread > 99 ? "99+" : unread}</Text></View>
                  ) : null}
                </View>
                <Text style={[styles.tabLabel, active && [styles.selected, { color: paletteFor(tab.id).accentText }]]} numberOfLines={1}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
    </ThemeProvider>
  );
}

const useStyles = createStyles((colors) => ({
  container: { flex: 1, backgroundColor: colors.backdrop, alignItems: "center" },
  center: { justifyContent: "center", padding: 24 },
  frame: { flex: 1, width: "100%", maxWidth: 760, backgroundColor: colors.background, overflow: "hidden" },
  back: { minHeight: 38, justifyContent: "center", paddingHorizontal: 13, borderRadius: 19, backgroundColor: colors.raised },
  backText: { color: colors.accent, fontWeight: "900", fontSize: 15 },
  toast: { backgroundColor: colors.raised, borderBottomWidth: 3, borderBottomColor: colors.accent, paddingHorizontal: 18, paddingVertical: 12 },
  toastTitle: { color: colors.accentText, fontWeight: "900", fontSize: 15 },
  toastText: { color: colors.text, marginTop: 3, fontSize: 13 },
  count: { position: "absolute", top: -4, left: 26, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  countText: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" },
  // Zemine derinlik veren, bölümün vurgu renginde iki soluk ışık
  glow: { position: "absolute", width: 420, height: 420, borderRadius: 210, backgroundColor: colors.accent, opacity: 0.025 },
  glowTop: { top: 40, right: -190 },
  glowBottom: { bottom: -40, left: -210 },
  header: { flexDirection: "row", alignItems: "center", minHeight: 58, gap: 10, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.bar, borderBottomWidth: 1, borderBottomColor: colors.border },
  brand: { fontSize: 20, fontWeight: "900", color: colors.accentText },
  tagline: { flex: 1, textAlign: "right", fontSize: 12, color: colors.muted },
  body: { flex: 1 },
  tabBar: { flexDirection: "row", backgroundColor: colors.bar, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  tab: { flex: 1, alignItems: "center", minHeight: 44, justifyContent: "center" },
  tabIcon: { fontSize: 20 },
  tabPill: { minWidth: 46, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  tabLabel: { fontSize: 11, color: colors.muted, marginTop: 3, fontWeight: "600" },
  selected: { fontWeight: "900" },
  logout: { color: colors.accent, fontWeight: "800", padding: 14 },
}));
