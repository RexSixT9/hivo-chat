import {
  View,
  Text,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  Pressable,
  ActivityIndicator,
} from "react-native";
import React, { useState } from "react";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/AuthScreen.styles";
import { LinearGradient } from "expo-linear-gradient";
import { Colors } from "@/constants/Colors";
import { SvgXml } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { useClerk, useSignIn, useSignUp } from "@clerk/expo";

type Mode = "login" | "register";

export default function AuthScreen() {
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const { setActive } = useClerk();

  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyingMode, setVerifyingMode] = useState<
    "login" | "login_mfa" | "register"
  >("register");
  const [formError, setFormError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<
    "email" | "password" | "handle" | "code" | null
  >(null);

  const router = useRouter();

  const clearError = () => {
    setFormError(null);
    setErrorField(null);
  };

  const fieldOnChange =
    (setter: (v: string) => void) =>
    (v: string) => {
      clearError();
      setter(v);
    };

  const fail = (message: string, field?: typeof errorField) => {
    setFormError(message);
    setErrorField(field ?? null);
  };

  const friendlyError = (error: unknown, mode: Mode): { message: string; field: typeof errorField } => {
    const raw = error instanceof Error ? error.message : "";
    if (/too many attempts|throttl|rate limit/i.test(raw))
      return {
        message: "Too many attempts. Please wait a moment and try again.",
        field: "password",
      };
    if (mode === "login") {
      if (/password/i.test(raw))
        return { message: "Incorrect password. Please try again.", field: "password" };
      if (/couldn't find|not found|identifier/i.test(raw))
        return { message: "No account found with this email address.", field: "email" };
      return { message: raw || "Unable to sign in. Please try again.", field: "email" };
    }
    if (/email.*exist|exist.*email/i.test(raw))
      return { message: "An account with this email already exists.", field: "email" };
    if (/username|handle|taken/i.test(raw))
      return { message: "This handle is already taken.", field: "handle" };
    return { message: raw || "Unable to create your account. Please try again.", field: "email" };
  };

  const handleSubmit = async () => {
    clearError();
    if (!email.trim() || !password.trim())
      return fail(
        mode === "register"
          ? "Please fill in all required fields."
          : "Please enter your email and password.",
      );
    if (mode === "register" && (!name.trim() || !handle.trim()))
      return fail("Please fill in all required fields.", !handle.trim() ? "handle" : undefined);
    setLoading(true);
    try {
      if (mode === "login") {
          if (!signIn) return;
          // Fresh read of the mutable resource so TypeScript cannot cache the
          // status value across mutations (e.g. after signIn.password()).
          const currentStatus = () => signIn.status;
          const result = await signIn.create({
          identifier: email.trim(),
          password: password,
        });
        if (result.error) {
          throw new Error(result.error.message);
        }

        console.info(
          "[auth] sign-in status:",
          currentStatus(),
          "| first factors:",
          JSON.stringify(signIn.supportedFirstFactors),
        );

        if (currentStatus() === "complete") {
          await setActive({ session: signIn.createdSessionId });
          router.replace("/(tabs)");
          return;
        }

        if (currentStatus() === "needs_first_factor") {
          const firstFactors = signIn.supportedFirstFactors ?? [];
          if (firstFactors.some((f) => f.strategy === "password")) {
            const pwdResult = await signIn.password({ password });
            if (pwdResult.error) {
              throw new Error(pwdResult.error.message);
            }
            if (currentStatus() === "complete") {
              await setActive({ session: signIn.createdSessionId });
              router.replace("/(tabs)");
              return;
            }
          }
          if (signIn.emailCode) {
            const sendResult = await signIn.emailCode.sendCode();
            if (sendResult.error) {
              throw new Error(sendResult.error.message);
            }
            setVerifyingMode("login");
            setVerifying(true);
            return;
          }
          console.error(
            "[auth] unhandled first-factor flow. status:",
            currentStatus(),
            "| factors:",
            JSON.stringify(firstFactors),
          );
          fail(
            "Sign-in needs an extra step that is not yet supported. Please check the console for details.",
            "password",
          );
          return;
        }

        if (currentStatus() === "needs_second_factor" && signIn.mfa) {
          const sendResult = await signIn.mfa.sendEmailCode();
          if (sendResult.error) {
            throw new Error(sendResult.error.message);
          }
          setVerifyingMode("login_mfa");
          setVerifying(true);
          return;
        }

        console.error("[auth] unhandled sign-in status:", currentStatus());
        fail("Unable to complete sign-in. Please try again.", "password");
        return;
      } else {
        if (!signUp) return;
        const spaceIdx = name.trim().indexOf(" ");
        const firstName =
          spaceIdx !== -1 ? name.trim().substring(0, spaceIdx) : name.trim();
        const lastName =
          spaceIdx !== -1 ? name.trim().substring(spaceIdx + 1) : "";
        const result = await signUp.create({
          emailAddress: email,
          password: password,
          firstName: firstName,
          lastName: lastName,
          username: handle.toLowerCase().replace(/\s/g, ""),
        });
        if (result.error) {
          throw new Error(result.error.message);
        }
        const sendResult = await signUp.verifications.sendEmailCode();
        if (sendResult.error) {
          throw new Error(sendResult.error.message);
        }
        setVerifyingMode("register");
        setVerifying(true);
      }
    } catch (error: any) {
      console.error("Error during authentication:", error);
      const { message, field } = friendlyError(error, mode);
      fail(message, field);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    clearError();
    if (!verificationCode.trim())
      return fail("Please enter the verification code.", "code");
    setLoading(true);
    try {
      if (verifyingMode === "register") {
        if (!signUp) return;
        const result = await signUp.verifications.verifyEmailCode({
          code: verificationCode,
        });
        if (result.error) {
          throw new Error(result.error.message);
        }
        if (signUp.status === "complete") {
          await setActive({ session: signUp.createdSessionId });
          router.replace("/(tabs)");
        } else {
          fail("Verification failed. Please check the code and try again.", "code");
        }
      } else {
        if (!signIn) return;
        if (verifyingMode === "login_mfa") {
          if (!signIn) return;
          await signIn.mfa.verifyEmailCode({
            code: verificationCode,
          });
        } else {
          await signIn.emailCode.verifyCode({
            code: verificationCode,
          });
        }
        if (signIn.status === "complete") {
          await setActive({ session: signIn.createdSessionId });
          router.replace("/(tabs)");
        } else {
          fail("Verification failed. Please check the code and try again.", "code");
        }
      }
    } catch (error: any) {
      console.error("Error during verification:", error);
      fail("The verification code is incorrect. Please check and try again.", "code");
    } finally {
      setLoading(false);
    }
  };

  const svgMarkup = `<svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M54 0c5.523 0 10 4.477 10 10v44c0 5.523-4.477 10-10 10H37.871C35.368 46.753 41.8 29.002 55.437 17.423a52 52 0 0 0-8.057 3.847C31.593 30.553 22.59 46.956 22.043 64H10c-1.127 0-2.21-.19-3.222-.533-.18-3.525.037-7.127.692-10.75 4.105-22.71 23.963-38.605 46.276-38.46a47 47 0 0 0-7.84-2.128C27.81 8.858 10.266 16.473 0 30.304V10C0 4.477 4.477 0 10 0z" fill="#fff"/></svg>`;

  if (verifying) {
    return (
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={styles.kav}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
          >
            {/* Logo */}
            <View style={styles.logoRow}>
              <LinearGradient
                colors={[Colors.primary, Colors.primaryContainer]}
                style={styles.logoBox}
              >
                <SvgXml xml={svgMarkup} width="50%" height="50%" />
              </LinearGradient>

              <Text style={styles.appName}>Hivo</Text>
            </View>

            {/* Hero Text */}
            <Text style={styles.heading}>Verify Email</Text>
            <Text style={styles.subheading}>
              Please enter the verification code sent to your email address.
            </Text>

            {/* Form */}
            <View style={styles.form}>
              <View style={styles.field}>
                <Text
                  style={[
                    styles.fieldLabel,
                    errorField === "code" && styles.fieldLabelError,
                  ]}
                >
                  Verification Code
                </Text>
                <TextInput
                  style={[styles.input, errorField === "code" && styles.inputError]}
                  value={verificationCode}
                  onChangeText={fieldOnChange(setVerificationCode)}
                  placeholder="123456"
                  placeholderTextColor={Colors.outlineVariant}
                  autoCapitalize="none"
                  keyboardType="number-pad"
                />
              </View>

              {/* Go Back */}
              <View style={styles.toggleRow}>
                <Text style={styles.toggleText}>
                  Didn&apos;t receive the code?
                </Text>
                <Pressable
                  onPress={() => {
                    clearError();
                    setVerificationCode("");
                    setVerifying(false);
                  }}
                  disabled={loading}
                >
                  <Text style={styles.toggleLink}>Go Back</Text>
                </Pressable>
              </View>

              {formError ? (
                <View style={styles.errorRow}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={16}
                    color={Colors.error}
                  />
                  <Text style={styles.errorText}>{formError}</Text>
                </View>
              ) : null}

              {/* Verify Btn */}
              <Pressable
                style={styles.btnWrapper}
                onPress={handleVerify}
                disabled={loading}
              >
                <LinearGradient
                  colors={[Colors.primary, Colors.primaryContainer]}
                  style={styles.btn}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color={Colors.onPrimary} />
                  ) : (
                    <>
                      <Text style={styles.btnText}>Verify Email</Text>
                      <Ionicons
                        name="arrow-forward"
                        color={Colors.onPrimary}
                        size={18}
                      />
                    </>
                  )}
                </LinearGradient>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.kav}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Logo */}
          <View style={styles.logoRow}>
            <LinearGradient
              colors={[Colors.primary, Colors.primaryContainer]}
              style={styles.logoBox}
            >
              <SvgXml xml={svgMarkup} width="50%" height="50%" />
            </LinearGradient>

            <Text style={styles.appName}>Hivo</Text>
          </View>

          {/* Hero Text */}
          <Text style={styles.heading}>
            {mode === "login"
              ? "Welcome back! Please sign in to continue."
              : "Create an account to get started."}
          </Text>
          <Text style={styles.subheading}>
            {mode === "login"
              ? "Enter your credentials below."
              : "Fill in the details to create your account."}
          </Text>

          {/* Form */}
          <View style={styles.form}>
            {mode === "register" && (
              <>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Full Name</Text>
                  <TextInput
                    style={styles.input}
                    value={name}
                    onChangeText={fieldOnChange(setName)}
                    placeholder="John Doe"
                    placeholderTextColor={Colors.outlineVariant}
                    autoCapitalize="words"
                  />
                </View>
                <View style={styles.field}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      errorField === "handle" && styles.fieldLabelError,
                    ]}
                  >
                    Handle
                  </Text>
                  <View
                    style={[
                      styles.handleRow,
                      errorField === "handle" && styles.handleRowError,
                    ]}
                  >
                    <Text style={styles.atSign}>@</Text>
                    <TextInput
                      style={[styles.input, styles.handleInput]}
                      value={handle}
                      onChangeText={fieldOnChange((v) =>
                        setHandle(v.toLowerCase().replace(/\s/g, "")),
                      )}
                      placeholder="johndoe"
                      placeholderTextColor={Colors.outlineVariant}
                      autoCapitalize="none"
                    />
                  </View>
                </View>
              </>
            )}

            <View style={styles.field}>
              <Text
                style={[
                  styles.fieldLabel,
                  errorField === "email" && styles.fieldLabelError,
                ]}
              >
                Email
              </Text>
              <TextInput
                style={[styles.input, errorField === "email" && styles.inputError]}
                value={email}
                onChangeText={fieldOnChange(setEmail)}
                placeholder="john@example.com"
                placeholderTextColor={Colors.outlineVariant}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <View style={styles.field}>
              <Text
                style={[
                  styles.fieldLabel,
                  errorField === "password" && styles.fieldLabelError,
                ]}
              >
                Password
              </Text>
              <TextInput
                style={[styles.input, errorField === "password" && styles.inputError]}
                value={password}
                onChangeText={fieldOnChange(setPassword)}
                placeholder="********"
                placeholderTextColor={Colors.outlineVariant}
                secureTextEntry
              />
            </View>

            {/* Toggle Mode */}
            <View style={styles.toggleRow}>
              <Text style={styles.toggleText}>
                {mode === "login"
                  ? "Don't have an account? Sign up"
                  : "Already have an account? Sign in"}
              </Text>
              <Pressable
                onPress={() => {
                  clearError();
                  setMode(mode === "login" ? "register" : "login");
                }}
              >
                <Text style={styles.toggleLink}>
                  {mode === "login" ? "Sign up" : "Sign in"}
                </Text>
              </Pressable>
            </View>

            {formError ? (
              <View style={styles.errorRow}>
                <Ionicons name="alert-circle-outline" size={16} color={Colors.error} />
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            ) : null}

            {/* Submit Btn */}
            <Pressable
              style={styles.btnWrapper}
              onPress={handleSubmit}
              disabled={loading}
            >
              <LinearGradient
                colors={[Colors.primary, Colors.primaryContainer]}
                style={styles.btn}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                {loading ? (
                  <ActivityIndicator size="small" color={Colors.onPrimary} />
                ) : (
                  <>
                    <Text style={styles.btnText}>
                      {mode === "login" ? "Sign in" : "Sign up"}
                    </Text>
                    <Ionicons
                      name="arrow-forward"
                      color={Colors.onPrimary}
                      size={18}
                    />
                  </>
                )}
              </LinearGradient>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
