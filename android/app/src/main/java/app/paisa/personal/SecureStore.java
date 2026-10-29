package app.paisa.personal;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Small secrets (the sign-in session), encrypted with an AES key that never leaves the Android Keystore. App backups
 *  are off, and a copied file is useless without the key, which stays on this phone. */
final class SecureStore {
    private static final String KEY="paipai-secrets";
    private final SharedPreferences prefs;
    SecureStore(Context context){prefs=context.getSharedPreferences("secure",Context.MODE_PRIVATE);}

    private SecretKey key() throws Exception {
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
        if(store.containsAlias(KEY))return (SecretKey)store.getKey(KEY,null);
        KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return generator.generateKey();
    }
    synchronized void put(String name,String value){
        try{
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key());
            byte[] sealed=cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            prefs.edit().putString(name,Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(sealed,Base64.NO_WRAP)).commit();
        }catch(Exception e){prefs.edit().remove(name).commit();}
    }
    /** The saved value, or null. A value that can't be decrypted (key gone after a reset) is dropped: sign in again. */
    synchronized String get(String name){
        String saved=prefs.getString(name,null);if(saved==null)return null;
        try{
            String[] parts=saved.split(":",2);Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)));
            return new String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),StandardCharsets.UTF_8);
        }catch(Exception e){prefs.edit().remove(name).commit();return null;}
    }
    synchronized void remove(String name){prefs.edit().remove(name).commit();}
}
