
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  ImageBackground,
  StyleSheet,
  Pressable,
  TextInput,
  TextInputProps,
  ScrollView,
  ActivityIndicator,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { authService } from './src/services/auth';
import { apiRequest, setSessionExpiredHandler } from './src/services/api';
import MainTabs from './src/screens/MainTabs';
import { palettes } from './src/theme';

const colors = palettes.rewards;

// Tarayıcının kaydırma çubukları ve form öğeleri de koyu temaya uyar.
if (Platform.OS === 'web') {
  document.documentElement.style.colorScheme = 'dark';
  document.body.style.backgroundColor = colors.backdrop;
}


const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

type Screen = 'home' | 'login' | 'register' | 'verify' | 'forgot' | 'reset' | 'dashboard';
type FormScreen = Exclude<Screen, 'home' | 'dashboard'>;

const forms: Record<FormScreen, { title: string; subtitle: string }> = {
  login: { title: 'Hoş Geldin!', subtitle: 'Hesabına giriş yap.' },
  register: { title: 'Aramıza Katıl', subtitle: 'Dostlarımıza destek olmak için kayıt ol.' },
  verify: { title: 'E-posta Doğrulama', subtitle: '6 haneli kodu yazarak adresini doğrula.' },
  forgot: { title: 'Şifremi Unuttum', subtitle: 'E-posta adresini yaz, sana 6 haneli bir kod gönderelim.' },
  reset: { title: 'Yeni Şifre Belirle', subtitle: 'Kodu ve yeni şifreni yaz.' },
};

export default function App() {
  const { width, height } = useWindowDimensions();

  const [screen, setScreen] = useState<Screen>('home');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [starting, setStarting] = useState<'loading' | 'offline' | 'done'>('loading');
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'success' | 'error'>('error');

  const scale = Math.min(width / 400, height / 750, 1.1);
  const logoSize = Math.max(85, Math.min(145, 125 * scale));
  const brandSize = Math.max(25, Math.min(36, 33 * scale));
  const buttonWidth = Math.min(width * 0.82, 340);

  function showMessage(text: string, type: 'success' | 'error' = 'error') {
    setMessage(text);
    setMessageType(type);
  }

  async function handleRegister() {
    if (!fullName.trim() || !email.trim() || !password) {
      showMessage('Lütfen tüm alanları doldur.');
      return;
    }

    if (!isEmail(email)) {
      showMessage('Geçerli bir e-posta adresi yaz.');
      return;
    }

    if (password.length < 10) {
      showMessage('Şifren en az 10 karakter olmalı.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      await apiRequest('/auth/register', 'POST', {
        full_name: fullName.trim(),
        email: email.trim(),
        password,
      });

      setScreen('verify');
      await requestCode('verify', 'Kaydın oluşturuldu. ');
    } catch (error: any) {
      showMessage(error.message || 'Kayıt sırasında hata oluştu.');
    } finally {
      setLoading(false);
    }
  }

  /** Kod ister ve nasıl ulaşacağını anlatır. E-posta kurulmamış geliştirme ortamında doğrulama kodu alana kendiliğinden yazılır. */
  async function requestCode(purpose: 'verify' | 'reset', prefix = '') {
    setCode('');
    const result = await apiRequest<{ delivery: string; development_code?: string }>(
      purpose === 'verify' ? '/auth/request-verification' : '/auth/request-password-reset',
      'POST',
      { email: email.trim() },
    );
    if (result.development_code) {
      setCode(result.development_code);
      showMessage(`${prefix}Doğrulama kodun yukarıdaki alana yazıldı. "E-postamı Doğrula" düğmesine dokun.`, 'success');
      return;
    }
    if (result.delivery !== 'unavailable') setWait(60);
    showMessage(prefix + (
      result.delivery === 'email'
        ? 'Adresin kayıtlıysa 6 haneli kod gönderildi. Gelen kutunu ve spam klasörünü kontrol et.'
        : result.delivery === 'unavailable'
          ? 'E-posta gönderimi şu anda kapalı. Bir yetkiliyle iletişime geç.'
          : purpose === 'reset'
            ? 'E-posta gönderimi henüz kurulmadı. Kod, sunucunun çalıştığı pencerede yazıyor.'
            : 'Bu adres kayıtlı değil veya zaten doğrulanmış.'
    ), 'success');
  }

  async function run(action: () => Promise<void>, fallback: string) {
    setLoading(true);
    setMessage('');
    try {
      await action();
    } catch (error: any) {
      showMessage(error.message || fallback);
    } finally {
      setLoading(false);
    }
  }

  function handleRequestCode(purpose: 'verify' | 'reset') {
    if (!isEmail(email)) {
      showMessage('Önce e-posta adresini yaz.');
      return;
    }
    run(async () => {
      if (purpose === 'reset') setScreen('reset');
      await requestCode(purpose);
    }, 'Kod istenemedi.');
  }

  function handleVerifyEmail() {
    if (!isEmail(email) || !/^\d{6}$/.test(code)) {
      showMessage('E-posta adresini ve 6 haneli kodu yaz.');
      return;
    }
    run(async () => {
      await apiRequest('/auth/verify-email', 'POST', { email: email.trim(), code });
      setCode('');
      if (user) {
        setScreen('dashboard');
      } else if (password) {
        // Yeni kayıt olan kişi şifresini ikinci kez yazmaz.
        await openAccount(password);
      } else {
        setScreen('login');
        showMessage('E-posta adresin doğrulandı. Şifreni yazıp giriş yapabilirsin.', 'success');
      }
    }, 'Doğrulama başarısız.');
  }

  function handleResetPassword() {
    if (!isEmail(email) || !/^\d{6}$/.test(code)) {
      showMessage('E-posta adresini ve 6 haneli kodu yaz.');
      return;
    }
    if (password.length < 10) {
      showMessage('Yeni şifren en az 10 karakter olmalı.');
      return;
    }
    run(async () => {
      await apiRequest('/auth/reset-password', 'POST', { email: email.trim(), code, new_password: password });
      setCode('');
      setPassword('');
      setScreen('login');
      showMessage('Şifren değiştirildi. Yeni şifrenle giriş yap.', 'success');
    }, 'Şifre değiştirilemedi.');
  }

  async function openAccount(secret: string) {
    await authService.login(email.trim(), secret);
    setUser(await authService.getProfile());
    setScreen('dashboard');
    setPassword('');
    setMessage('');
  }

  /** Saklanan oturum varsa giriş ekranı gösterilmeden devam edilir. */
  async function restore() {
    setStarting('loading');
    try {
      const result = await authService.restore();
      if (result === 'offline') {
        setStarting('offline');
        return;
      }
      if (result === 'ok') {
        setUser(await authService.getProfile());
        setScreen('dashboard');
      }
      setStarting('done');
    } catch {
      setStarting('offline');
    }
  }

  useEffect(() => {
    restore();
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function handleLogin() {
    if (!email.trim() || !password) {
      showMessage('E-posta ve şifreni gir.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      await openAccount(password);
    } catch (error: any) {
      showMessage(error.message || 'Giriş yapılamadı.');
    } finally {
      setLoading(false);
    }
  }

  function logout(nextScreen: Screen = 'home', text = '') {
    authService.logout();
    // Sonraki kişi, öncekinin kaldığı ekranda açılmasın.
    if (Platform.OS === 'web') window.history.replaceState(null, '');
    setUser(null);
    setPassword('');
    setScreen(nextScreen);
    showMessage(text);
  }

  useEffect(() => {
    setSessionExpiredHandler(() => logout('login', 'Oturumun sona erdi. Tekrar giriş yap.'));
    return () => setSessionExpiredHandler(null);
  }, []);

  function goTo(nextScreen: Screen) {
    setMessage('');
    setScreen(nextScreen);
  }

  const renderMessage = () => {
    if (!message) return null;

    return (
      <View
        style={[
          styles.messageBox,
          messageType === 'success' ? styles.successBox : styles.errorBox,
        ]}
      >
        <Text style={styles.messageText}>{message}</Text>
      </View>
    );
  };

  const renderButton = (
    label: string,
    action: () => void,
    secondary = false,
    disabled = false,
  ) => (
    <Pressable
      style={({ pressed }) => [
        secondary ? styles.secondaryButton : styles.primaryButton,
        pressed && styles.pressed,
        (loading || disabled) && styles.disabledButton,
      ]}
      onPress={action}
      disabled={loading || disabled}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator color={secondary ? colors.accentText : colors.onAccent} />
      ) : (
        <Text style={secondary ? styles.secondaryButtonText : styles.primaryButtonText}>
          {label}
        </Text>
      )}
    </Pressable>
  );

  const renderInput = (
    placeholder: string,
    value: string,
    onChangeText: (text: string) => void,
    options: {
      secureTextEntry?: boolean;
      keyboardType?: 'default' | 'email-address';
      autoCapitalize?: 'none' | 'words' | 'sentences';
      autoComplete?: TextInputProps['autoComplete'];
      onSubmit?: () => void;
    } = {},
  ) => (
    <TextInput
      style={styles.input}
      placeholder={placeholder}
      placeholderTextColor={colors.placeholder}
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={options.secureTextEntry}
      keyboardType={options.keyboardType || 'default'}
      autoCapitalize={options.autoCapitalize || 'sentences'}
      autoCorrect={false}
      autoComplete={options.autoComplete}
      onSubmitEditing={options.onSubmit}
      accessibilityLabel={placeholder}
    />
  );

  const renderCodeInput = (onSubmit?: () => void) => (
    <TextInput
      style={[styles.input, styles.codeInput]}
      placeholder="6 haneli kod"
      placeholderTextColor={colors.placeholder}
      value={code}
      onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
      keyboardType="number-pad"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={6}
      onSubmitEditing={onSubmit}
      accessibilityLabel="6 haneli kod"
    />
  );

  const renderLink = (label: string, action: () => void) => (
    <Pressable onPress={action} accessibilityRole="button">
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );

  if (screen === 'dashboard' && user) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <MainTabs user={user} onLogout={() => logout()} onDeleted={() => logout('login', 'Hesabın silindi.')} onVerify={() => { setEmail(user.email); setPassword(''); goTo('verify'); }} />
      </SafeAreaProvider>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      <Image
        source={require('./assets/patidestek-park-scene.jpg')}
        style={styles.blurBackground}
        resizeMode="cover"
        blurRadius={18}
      />

      <ImageBackground
        source={require('./assets/patidestek-park-scene.jpg')}
        style={styles.mainImage}
        resizeMode="contain"
      >
        <View style={styles.tint} pointerEvents="none" />
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {starting === 'offline' && screen === 'home' && (
            <View style={styles.formCard}>
              <Text style={styles.formTitle}>Bağlantı Kurulamadı</Text>
              <Text style={styles.formSubtitle}>Oturumun duruyor. Bağlantını kontrol edip tekrar dene.</Text>
              {renderButton('Tekrar Dene', restore)}
              {renderLink('Başka hesapla giriş yap', () => { setStarting('done'); goTo('login'); })}
            </View>
          )}

          {starting === 'loading' && <ActivityIndicator size="large" color={colors.accentText} accessibilityLabel="Açılıyor" />}

          {starting === 'done' && screen === 'home' && (
            <View style={styles.centerContent}>
              <Image
                source={require('./assets/patidestek-logo-transparent.png')}
                style={{ width: logoSize, height: logoSize }}
                resizeMode="contain"
              />

              <Text style={[styles.brand, { fontSize: brandSize }]}>
                PatiDestek
              </Text>

              <Text style={styles.slogan}>Sokaktaki Dostlarımız İçin</Text>
              <Text style={styles.slogan}>Birlikte Daha Güçlüyüz</Text>

              <Text style={styles.heart}>━━━━ ♡ ━━━━</Text>

              <View style={[styles.buttons, { width: Math.min(width * 0.68, 245) }]}>
                {renderButton('Giriş Yap', () => goTo('login'))}
                {renderButton('Kayıt Ol', () => goTo('register'), true)}
              </View>
            </View>
          )}

          {starting === 'done' && screen !== 'home' && screen !== 'dashboard' && (
            <View style={styles.formCard}>
              <Image
                source={require('./assets/patidestek-logo-transparent.png')}
                style={styles.smallLogo}
                resizeMode="contain"
              />

              <Text style={styles.formTitle}>{forms[screen].title}</Text>
              <Text style={styles.formSubtitle}>{forms[screen].subtitle}</Text>

              {screen === 'register' && renderInput('Ad Soyad', fullName, setFullName, {
                autoCapitalize: 'words',
                autoComplete: 'name',
              })}

              {renderInput('E-posta adresi', email, setEmail, {
                keyboardType: 'email-address',
                autoCapitalize: 'none',
                autoComplete: 'email',
                onSubmit: screen === 'forgot' ? () => handleRequestCode('reset') : undefined,
              })}

              {screen === 'login' && (
                <>
                  {renderInput('Şifre', password, setPassword, {
                    secureTextEntry: true,
                    autoCapitalize: 'none',
                    autoComplete: 'current-password',
                    onSubmit: handleLogin,
                  })}
                  {renderButton('Giriş Yap', handleLogin)}
                </>
              )}

              {screen === 'register' && (
                <>
                  {renderInput('Şifre (en az 10 karakter)', password, setPassword, {
                    secureTextEntry: true,
                    autoCapitalize: 'none',
                    autoComplete: 'new-password',
                    onSubmit: handleRegister,
                  })}
                  {renderButton('Kayıt Ol', handleRegister)}
                </>
              )}

              {screen === 'verify' && (
                <>
                  {renderCodeInput(handleVerifyEmail)}
                  {renderButton('E-postamı Doğrula', handleVerifyEmail)}
                  {renderButton(wait ? `Yeni kod iste (${wait} sn)` : 'Yeni Kod İste', () => handleRequestCode('verify'), true, wait > 0)}
                </>
              )}

              {screen === 'forgot' && renderButton('Kod Gönder', () => handleRequestCode('reset'))}

              {screen === 'reset' && (
                <>
                  {renderCodeInput()}
                  {renderInput('Yeni şifre (en az 10 karakter)', password, setPassword, {
                    secureTextEntry: true,
                    autoCapitalize: 'none',
                    autoComplete: 'new-password',
                    onSubmit: handleResetPassword,
                  })}
                  {renderButton('Şifremi Değiştir', handleResetPassword)}
                  {renderButton(wait ? `Yeni kod iste (${wait} sn)` : 'Yeni Kod İste', () => handleRequestCode('reset'), true, wait > 0)}
                </>
              )}

              {renderMessage()}

              {screen === 'login' && (
                <>
                  {renderLink('Şifremi unuttum', () => { setPassword(''); goTo('forgot'); })}
                  {renderLink('E-posta doğrulama', () => { setPassword(''); goTo('verify'); })}
                </>
              )}
              {screen === 'register' && renderLink('Zaten hesabın var mı? Giriş yap', () => goTo('login'))}
              {(screen === 'forgot' || screen === 'reset') && renderLink('Giriş ekranına dön', () => { setPassword(''); goTo('login'); })}
              {screen === 'verify' && (user
                ? renderLink('Uygulamaya dön', () => goTo('dashboard'))
                : renderLink('Giriş ekranına dön', () => goTo('login')))}

              {screen === 'verify' && user ? null : (
                <Pressable onPress={() => goTo('home')} accessibilityRole="button">
                  <Text style={styles.backText}>← Ana sayfaya dön</Text>
                </Pressable>
              )}
            </View>
          )}
        </ScrollView>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.backdrop,
    overflow: 'hidden',
  },
  blurBackground: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  tint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8,14,11,0.58)',
  },
  mainImage: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  centerContent: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'center',
  },
  brand: {
    color: colors.accentText,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: '#04120C',
    textShadowRadius: 9,
  },
  slogan: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
    textShadowColor: '#04120C',
    textShadowRadius: 9,
  },
  heart: {
    color: colors.accent,
    fontSize: 17,
    marginTop: 7,
    marginBottom: 10,
    textShadowColor: '#04120C',
    textShadowRadius: 6,
  },
  buttons: {
    gap: 10,
    maxWidth: 245,
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: 28,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.accentText,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 9,
  },
  primaryButtonText: {
    color: colors.onAccent,
    fontSize: 16,
    fontWeight: '800',
  },
  secondaryButton: {
    minHeight: 48,
    borderRadius: 28,
    backgroundColor: 'rgba(19,34,26,0.92)',
    borderWidth: 2,
    borderColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 9,
  },
  secondaryButtonText: {
    color: colors.accentText,
    fontSize: 16,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.98 }],
  },
  disabledButton: {
    opacity: 0.65,
  },
  formCard: {
    width: '100%',
    maxWidth: 430,
    backgroundColor: 'rgba(19,34,26,0.95)',
    borderRadius: 25,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  smallLogo: {
    width: 76,
    height: 76,
    marginBottom: 5,
  },
  formTitle: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 6,
  },
  formSubtitle: {
    color: colors.muted,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 17,
  },
  input: {
    width: '100%',
    height: 49,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    paddingHorizontal: 15,
    marginBottom: 11,
    backgroundColor: colors.bar,
    outlineColor: colors.accent,
    color: colors.text,
    fontSize: 15,
  },
  codeInput: {
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 6,
  },
  messageBox: {
    width: '100%',
    padding: 12,
    borderRadius: 12,
    marginTop: 14,
  },
  successBox: {
    backgroundColor: colors.raised,
  },
  errorBox: {
    backgroundColor: colors.redSoft,
  },
  messageText: {
    color: colors.text,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
  },
  linkText: {
    color: colors.accentText,
    fontWeight: '700',
    marginTop: 17,
    textAlign: 'center',
  },
  backText: {
    color: colors.muted,
    marginTop: 17,
    textAlign: 'center',
  },
});
