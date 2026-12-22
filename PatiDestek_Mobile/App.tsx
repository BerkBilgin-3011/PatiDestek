
import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  ImageBackground,
  StyleSheet,
  Pressable,
  TextInput,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { authService } from './src/services/auth';
import { API_URL } from './src/services/api';
import MainTabs from './src/screens/MainTabs';



type Screen = 'home' | 'login' | 'register' | 'verify' | 'dashboard';

export default function App() {
  const { width, height } = useWindowDimensions();

  const [screen, setScreen] = useState<Screen>('home');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [refreshToken, setRefreshToken] = useState('');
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

  async function apiRequest(path: string, method: string, body?: object) {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const detail = data.detail;
      const errorText = Array.isArray(detail)
        ? detail.map((item: any) => item.msg).join(', ')
        : typeof detail === 'string'
          ? detail
          : 'İşlem gerçekleştirilemedi.';

      throw new Error(errorText);
    }

    return data;
  }

  async function handleRegister() {
    if (!fullName.trim() || !email.trim() || !password) {
      showMessage('Lütfen tüm alanları doldur.');
      return;
    }

    if (password.length < 10) {
      showMessage(' ?ifren en az 10 karakter olmalı.');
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

      showMessage(
        'Kaydın oluşturuldu.  ?imdi e-posta doğrulama isteği gönderebilirsin.',
        'success',
      );
      setScreen('verify');
    } catch (error: any) {
      showMessage(error.message || 'Kayıt sırasında hata oluştu.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestVerification() {
    if (!email.trim()) {
      showMessage('Önce e-posta adresini gir.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      await apiRequest(
        `/auth/request-verification?email=${encodeURIComponent(email.trim())}`,
        'POST',
      );

      showMessage('Doğrulama isteği gönderildi.', 'success');
    } catch (error: any) {
      showMessage(error.message || 'Doğrulama isteği gönderilemedi.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyEmail() {
    if (!verificationToken.trim()) {
      showMessage('Lütfen doğrulama tokenını gir.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      await apiRequest('/auth/verify-email', 'POST', {
        token: verificationToken.trim(),
      });

      showMessage('E-posta adresin doğrulandı.  ?imdi giriş yapabilirsin.', 'success');
      setPassword('');
      setVerificationToken('');
      setScreen('login');
    } catch (error: any) {
      showMessage(error.message || 'Doğrulama başarısız.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin() {
    if (!email.trim() || !password) {
      showMessage('E-posta ve şifreni gir.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const data = await authService.login(email.trim(), password);

      setAccessToken(data.access_token);
      setRefreshToken(data.refresh_token);

      const profile = await authService.getProfile();
      setUser(profile);
      setScreen('dashboard');
      setPassword('');
      setMessage('');
    } catch (error: any) {
      showMessage(error.message || 'Giriş yapılamadı.');
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    setAccessToken('');
    setRefreshToken('');
    setUser(null);
    setPassword('');
    setScreen('home');
    showMessage('');
  }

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
  ) => (
    <Pressable
      style={({ pressed }) => [
        secondary ? styles.secondaryButton : styles.primaryButton,
        pressed && styles.pressed,
        loading && styles.disabledButton,
      ]}
      onPress={action}
      disabled={loading}
    >
      {loading ? (
        <ActivityIndicator color={secondary ? '#315E39' : '#FFFFFF'} />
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
    } = {},
  ) => (
    <TextInput
      style={styles.input}
      placeholder={placeholder}
      placeholderTextColor="#78917D"
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={options.secureTextEntry}
      keyboardType={options.keyboardType || 'default'}
      autoCapitalize={options.autoCapitalize || 'sentences'}
      autoCorrect={false}
    />
  );

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      <Image
        source={require('./assets/patidestek-park-scene.jpg')}
        style={styles.blurBackground}
        resizeMode="cover"
        blurRadius={18}
      />

      <View style={styles.tint} />

      <ImageBackground
        source={require('./assets/patidestek-park-scene.jpg')}
        style={styles.mainImage}
        resizeMode="contain"
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {screen === 'home' && (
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

          {(screen === 'login' || screen === 'register' || screen === 'verify') && (
            <View style={styles.formCard}>
              <Image
                source={require('./assets/patidestek-logo-transparent.png')}
                style={styles.smallLogo}
                resizeMode="contain"
              />

              <Text style={styles.formTitle}>
                {screen === 'login'
                  ? 'Hoş Geldin!'
                  : screen === 'register'
                    ? 'Aramıza Katıl'
                    : 'E-posta Doğrulama'}
              </Text>

              <Text style={styles.formSubtitle}>
                {screen === 'login'
                  ? 'Hesabına giriş yap.'
                  : screen === 'register'
                    ? 'Dostlarımıza destek olmak için kayıt ol.'
                    : 'E-posta adresini doğrulamak için devam et.'}
              </Text>

              {screen === 'register' && (
                renderInput('Ad Soyad', fullName, setFullName, {
                  autoCapitalize: 'words',
                })
              )}

              {screen !== 'verify' && (
                renderInput('E-posta adresi', email, setEmail, {
                  keyboardType: 'email-address',
                  autoCapitalize: 'none',
                })
              )}

              {screen === 'login' || screen === 'register' ? (
                renderInput(' ?ifre', password, setPassword, {
                  secureTextEntry: true,
                  autoCapitalize: 'none',
                })
              ) : null}

              {screen === 'verify' && (
                <>
                  {renderInput('Doğrulama tokenı', verificationToken, setVerificationToken, {
                    autoCapitalize: 'none',
                  })}
                  {renderButton('Doğrulama İsteği Gönder', handleRequestVerification, true)}
                  {renderButton('E-postamı Doğrula', handleVerifyEmail)}
                </>
              )}

              {screen === 'login' && renderButton('Giriş Yap', handleLogin)}
              {screen === 'register' && renderButton('Kayıt Ol', handleRegister)}

              {renderMessage()}

              {screen === 'login' && (
                <Pressable onPress={() => goTo('verify')}>
                  <Text style={styles.linkText}>E-posta doğrulama</Text>
                </Pressable>
              )}

              {screen === 'register' && (
                <Pressable onPress={() => goTo('login')}>
                  <Text style={styles.linkText}>Zaten hesabın var mı? Giriş yap</Text>
                </Pressable>
              )}

              {screen === 'verify' && (
                <Pressable onPress={() => goTo('login')}>
                  <Text style={styles.linkText}>Giriş ekranına dön</Text>
                </Pressable>
              )}

              <Pressable onPress={() => goTo('home')}>
                <Text style={styles.backText}>← Ana sayfaya dön</Text>
              </Pressable>
            </View>
          )}

          {screen === 'dashboard' && (
            <MainTabs user={user} onLogout={logout} />
          )}

          {false && (
            <View style={styles.formCard}>
              <Image
                source={require('./assets/patidestek-logo-transparent.png')}
                style={styles.smallLogo}
                resizeMode="contain"
              />

              <Text style={styles.formTitle}>Hoş geldin, {user?.full_name || 'Dostumuz'}!</Text>
              <Text style={styles.formSubtitle}>
                PatiDestek hesabına başarıyla giriş yaptın.
              </Text>

              <View style={styles.profileInfo}>
                <Text style={styles.profileText}>E-posta: {user?.email}</Text>
                <Text style={styles.profileText}>Rol: {user?.role}</Text>
                <Text style={styles.profileText}>
                  Güven seviyesi: {user?.trust_level}
                </Text>
                <Text style={styles.profileText}>
                  E-posta doğrulandı: {user?.is_verified ? 'Evet' : 'Hayır'}
                </Text>
              </View>

              {renderButton('Çıkış Yap', logout)}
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
    backgroundColor: '#EAF3E7',
    overflow: 'hidden',
  },
  blurBackground: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  tint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(235,245,230,0.12)',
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
    color: '#285632',
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: '#FFFFFF',
    textShadowRadius: 9,
  },
  slogan: {
    color: '#24482C',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
    textShadowColor: '#FFFFFF',
    textShadowRadius: 9,
  },
  heart: {
    color: '#398A42',
    fontSize: 17,
    marginTop: 7,
    marginBottom: 10,
    textShadowColor: '#FFFFFF',
    textShadowRadius: 6,
  },
  buttons: {
    gap: 10,
    maxWidth: 245,
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: 28,
    backgroundColor: '#347642',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 9,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  secondaryButton: {
    minHeight: 48,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 2,
    borderColor: '#315E39',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 9,
  },
  secondaryButtonText: {
    color: '#315E39',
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
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: 25,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(49,94,57,0.25)',
  },
  smallLogo: {
    width: 76,
    height: 76,
    marginBottom: 5,
  },
  formTitle: {
    color: '#285632',
    fontSize: 26,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 6,
  },
  formSubtitle: {
    color: '#526B57',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 17,
  },
  input: {
    width: '100%',
    height: 49,
    borderWidth: 1,
    borderColor: '#B9CEBA',
    borderRadius: 13,
    paddingHorizontal: 15,
    marginBottom: 11,
    backgroundColor: '#FFFFFF',
    color: '#24482C',
    fontSize: 15,
  },
  messageBox: {
    width: '100%',
    padding: 12,
    borderRadius: 12,
    marginTop: 14,
  },
  successBox: {
    backgroundColor: '#E3F4E5',
  },
  errorBox: {
    backgroundColor: '#FCE8E6',
  },
  messageText: {
    color: '#315E39',
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
  },
  linkText: {
    color: '#347642',
    fontWeight: '700',
    marginTop: 17,
    textAlign: 'center',
  },
  backText: {
    color: '#718477',
    marginTop: 17,
    textAlign: 'center',
  },
  profileInfo: {
    width: '100%',
    backgroundColor: '#EDF5ED',
    borderRadius: 13,
    padding: 15,
    marginVertical: 15,
    gap: 9,
  },
  profileText: {
    color: '#315E39',
    fontSize: 14,
  },
});




