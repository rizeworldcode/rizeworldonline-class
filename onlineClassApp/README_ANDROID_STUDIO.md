# 🚀 Android Studio Setup & Quick Run Guide

Welcome! Your project **RizeWorld Live Class** has been fully configured for **Android Studio** on Windows.

---

## ⚡ Fast Method: 1-Click Launchers (No Waiting)

In `d:\aman roney\onlineClassApp\onlineClassApp`:

1. **Start the Backend Server**:
   - Double-click `start_live_class.bat` and press `1`
   - OR open `backend` and double-click `start_backend.bat`.
   - The server will run on `http://localhost:5001`.

2. **Open in Android Studio**:
   - Double-click `open_in_android_studio.bat`.

3. **Build APK Directly on Windows**:
   - In `android-app`, double-click `build_apk.bat`.
   - It will compile the Java code, package web assets, and sign `RizeWorldLiveClass.apk` in ~3 seconds.

4. **Install & Run on Emulator or Phone**:
   - In `android-app`, double-click `install_and_run.bat`.
   - It will automatically install `RizeWorldLiveClass.apk` and launch it on your screen.

---

## 🛠️ First-Time Android Studio Setup (Step-by-Step)

Since this is your **first time installing Android Studio**, follow these simple steps to set up your Virtual Device (Emulator) and run the project:

### Step 1: Open the Project in Android Studio
1. Open **Android Studio** from your Windows Start Menu (or double-click `open_in_android_studio.bat`).
2. On the welcome screen, click **Open** (or `File` -> `Open`).
3. Select this folder:
   ```
   D:\aman roney\onlineClassApp\onlineClassApp\android-app
   ```
4. Click **OK**. Android Studio will load the project with standard Gradle files and detect your Android SDK.

---

### Step 2: Create an Android Virtual Device (Emulator)
To run the app on your computer, you need an Android emulator:
1. In Android Studio, look at the top toolbar and click **Tools** ➔ **Device Manager** (or the phone icon on the right sidebar).
2. Click the **+** button (or **Create Device**).
3. Select a phone model (Recommended: **Pixel 7** or **Pixel 8**), then click **Next**.
4. In the **System Image** list, select **Android 35** or **Android 37** (which is already downloaded on your PC), then click **Next**.
5. Click **Finish**.
6. In Device Manager, click the **▶️ (Play)** button next to your new device. The Android emulator phone will appear on your desktop!

---

### Step 3: Run the Program
1. In Android Studio's top toolbar, ensure **app** is selected in the run configuration dropdown and your newly launched emulator is selected in the device dropdown.
2. Click the **green Play button (▶️ Run)** or press `Shift + F10`.
3. Android Studio will build and install the app onto the emulator screen!

---

## 📱 Running on a Physical Android Phone (Optional)
If you prefer testing on your real Android phone:
1. Go to your phone's **Settings** ➔ **About Phone** ➔ Tap **Build Number** 7 times to enable Developer Mode.
2. In **Developer Options**, turn on **USB Debugging**.
3. Connect your phone to your PC via a USB cable and tap **Allow USB Debugging** on the phone screen.
4. Double-click `install_and_run.bat` (or select your phone from Android Studio's dropdown and click ▶️ Run).

---

## 🔑 Default Login Accounts for Testing
- **Student Account**:
  - ID: `RW-STU-2026`
  - Password: `rize12345`
- **Trainer Faculty Account**:
  - ID: `RW-TRN-104`
  - Password: `trainer123`
