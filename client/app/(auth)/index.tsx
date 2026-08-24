import {
  View,
  Text,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  Pressable,
  ActivityIndicator,
  Alert,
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

  const router = useRouter();

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim())
      return Alert.alert("Validation", "Please fill in all required fields.");
    if (mode === "register" && (!name.trim() || !handle.trim()))
      return Alert.alert("Validation", "Please fill in all required fields.");
    setLoading(true);
    try {
      if (mode === "login") {
        if (!signIn) return;
        const result = await signIn.create({
          identifier: email,
          password: password,
        });
        if (result.error) {
          throw new Error(result.error.message);
        }
        if (signIn.status === "complete") {
          await setActive({ session: signIn.createdSessionId });
          router.replace("/(tabs)");
        } else if (signIn.status === "needs_first_factor" && signIn.emailCode) {
          await signIn.emailCode.sendCode();
          setVerifyingMode("login");
          setVerifying(true);
        } else if (signIn.status === "needs_second_factor" && signIn.mfa) {
          await signIn.mfa.sendEmailCode();
          setVerifyingMode("login_mfa");
          setVerifying(true);
        }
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
      Alert.alert(
        "Authentication Error",
        error instanceof Error ? error.message : "An unknown error occurred.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    if (!verificationCode.trim())
      return Alert.alert("Validation", "Please enter the verification code.");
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
          Alert.alert(
            "Verification Error",
            "Please check your email for the verification code and try again.",
          );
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
          Alert.alert(
            "Verification Error",
            "Please check your email for the verification code and try again.",
          );
        }
      }
    } catch (error: any) {
      console.error("Error during verification:", error);
      Alert.alert(
        "Verification Error",
        error instanceof Error ? error.message : "An unknown error occurred.",
      );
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
                <Text style={styles.fieldLabel}>Verification Code</Text>
                <TextInput
                  style={styles.input}
                  value={verificationCode}
                  onChangeText={setVerificationCode}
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
                    setVerificationCode("");
                    setVerifying(false);
                  }}
                  disabled={loading}
                >
                  <Text style={styles.toggleLink}>Go Back</Text>
                </Pressable>
              </View>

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
                    onChangeText={setName}
                    placeholder="John Doe"
                    placeholderTextColor={Colors.outlineVariant}
                    autoCapitalize="words"
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Handle</Text>
                  <View style={styles.handleRow}>
                    <Text style={styles.atSign}>@</Text>
                    <TextInput
                      style={[styles.input, styles.handleInput]}
                      value={handle}
                      onChangeText={(v) =>
                        setHandle(v.toLowerCase().replace(/\s/g, ""))
                      }
                      placeholder="johndoe"
                      placeholderTextColor={Colors.outlineVariant}
                      autoCapitalize="none"
                    />
                  </View>
                </View>
              </>
            )}

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="john@example.com"
                placeholderTextColor={Colors.outlineVariant}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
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
                onPress={() => setMode(mode === "login" ? "register" : "login")}
              >
                <Text style={styles.toggleLink}>
                  {mode === "login" ? "Sign up" : "Sign in"}
                </Text>
              </Pressable>
            </View>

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
