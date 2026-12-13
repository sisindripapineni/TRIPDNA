package com.tripdna.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "SecureSession")
public class SecureSessionPlugin extends Plugin {

    private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    private static final String KEY_ALIAS = "tripdna_session_aes_key_v1";
    private static final String PREFS_NAME = "tripdna_secure_session";
    private static final String KEY_CIPHER = "enc_token";
    private static final String KEY_IV = "enc_iv";
    private static final String KEY_REMEMBER = "remember_me";
    private static final int GCM_TAG_BITS = 128;

    private SecretKey getOrCreateKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(ANDROID_KEYSTORE);
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) {
            KeyStore.Entry entry = keyStore.getEntry(KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }
        KeyGenerator keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build();
        keyGen.init(spec);
        return keyGen.generateKey();
    }

    private SharedPreferences getPrefs() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void setSession(PluginCall call) {
        String token = call.getString("token", "");
        boolean rememberMe = Boolean.TRUE.equals(call.getBoolean("rememberMe", true));
        if (token == null || token.trim().isEmpty() || !rememberMe) {
            getPrefs().edit().clear().apply();
            JSObject ret = new JSObject();
            ret.put("stored", false);
            ret.put("keystoreBacked", true);
            call.resolve(ret);
            return;
        }
        try {
            SecretKey key = getOrCreateKey();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] iv = cipher.getIV();
            byte[] encrypted = cipher.doFinal(token.getBytes(StandardCharsets.UTF_8));

            getPrefs()
                .edit()
                .putString(KEY_CIPHER, Base64.encodeToString(encrypted, Base64.NO_WRAP))
                .putString(KEY_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
                .putBoolean(KEY_REMEMBER, true)
                .apply();

            JSObject ret = new JSObject();
            ret.put("stored", true);
            ret.put("keystoreBacked", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Android Keystore encryption failed", e);
        }
    }

    @PluginMethod
    public void getSession(PluginCall call) {
        SharedPreferences prefs = getPrefs();
        String cipherB64 = prefs.getString(KEY_CIPHER, null);
        String ivB64 = prefs.getString(KEY_IV, null);
        boolean rememberMe = prefs.getBoolean(KEY_REMEMBER, true);

        JSObject ret = new JSObject();
        ret.put("keystoreBacked", true);
        if (cipherB64 == null || ivB64 == null) {
            ret.put("token", JSObject.NULL);
            ret.put("rememberMe", rememberMe);
            call.resolve(ret);
            return;
        }
        try {
            SecretKey key = getOrCreateKey();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            byte[] iv = Base64.decode(ivB64, Base64.NO_WRAP);
            byte[] encrypted = Base64.decode(cipherB64, Base64.NO_WRAP);
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
            String token = new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);

            ret.put("token", token);
            ret.put("rememberMe", rememberMe);
            call.resolve(ret);
        } catch (Exception e) {
            // Clear unreadable cipher if key rotated or tampered
            prefs.edit().clear().apply();
            ret.put("token", JSObject.NULL);
            ret.put("rememberMe", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void clearSession(PluginCall call) {
        getPrefs().edit().clear().apply();
        JSObject ret = new JSObject();
        ret.put("cleared", true);
        ret.put("keystoreBacked", true);
        call.resolve(ret);
    }
}
