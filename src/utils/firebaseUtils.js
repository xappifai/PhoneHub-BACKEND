const admin = require('firebase-admin');

// Initialize Firebase Admin SDK if not already initialized
if (!admin.apps.length) {
  try {
    const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_KEY ? 
      JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY) : null;
    
    if (serviceAccount) {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET
      });
    }
  } catch (error) {
    console.error('Firebase Admin initialization failed:', error);
  }
}

const bucket = admin.apps.length > 0 ? admin.storage().bucket() : null;

/**
 * Delete a file from Firebase Storage
 * @param {string} fileUrl - The full URL of the file to delete
 * @returns {Promise<boolean>} - True if successful, false otherwise
 */
async function deleteFileFromFirebase(fileUrl) {
  if (!bucket) {
    console.warn('Firebase Storage not initialized, skipping file deletion');
    return false;
  }

  try {
    // Extract file path from URL
    const url = new URL(fileUrl);
    const pathMatch = url.pathname.match(/\/o\/(.+?)\?/);
    
    if (!pathMatch) {
      console.error('Could not extract file path from URL:', fileUrl);
      return false;
    }

    const filePath = decodeURIComponent(pathMatch[1]);
    
    // Delete the file
    await bucket.file(filePath).delete();
    console.log('Successfully deleted file:', filePath);
    return true;
  } catch (error) {
    console.error('Error deleting file from Firebase:', error);
    return false;
  }
}

/**
 * Delete multiple files from Firebase Storage
 * @param {string[]} fileUrls - Array of file URLs to delete
 * @returns {Promise<number>} - Number of files successfully deleted
 */
async function deleteFilesFromFirebase(fileUrls) {
  if (!Array.isArray(fileUrls) || fileUrls.length === 0) {
    return 0;
  }

  const deletePromises = fileUrls.map(url => deleteFileFromFirebase(url));
  const results = await Promise.allSettled(deletePromises);
  
  const successCount = results.filter(result => result.status === 'fulfilled' && result.value === true).length;
  
  console.log(`Deleted ${successCount}/${fileUrls.length} files from Firebase`);
  return successCount;
}

module.exports = {
  deleteFileFromFirebase,
  deleteFilesFromFirebase
};
