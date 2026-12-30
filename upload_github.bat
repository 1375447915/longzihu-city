@echo off
setlocal
cd /d "%~dp0"
echo ============================================================
echo   Longzihu City - Upload to GitHub
echo ============================================================
echo.
echo   Create a classic token with "repo" scope first:
echo   https://github.com/settings/tokens/new
echo.

set /p GH_USER="GitHub username: "
set /p GH_TOKEN="Token (ghp_...): "
set /p GH_REPO="Repo name [longzihu-city]: "
if "%GH_REPO%"=="" set GH_REPO=longzihu-city

echo.
echo [1/4] Creating private repository "%GH_REPO%" ...
curl -s -X POST https://api.github.com/user/repos -H "Authorization: Bearer %GH_TOKEN%" -H "Accept: application/vnd.github+json" -d "{\"name\":\"%GH_REPO%\",\"private\":true}" > _gh_create.json
findstr /C:"already exists" _gh_create.json >nul
if not errorlevel 1 goto EXISTS
findstr full_name _gh_create.json
if errorlevel 1 goto FAIL
del _gh_create.json
goto CONTINUE

:EXISTS
echo   Repository already exists on your account, uploading to it ...
del _gh_create.json

:CONTINUE
echo [2/4] Preparing local git ...
if not exist .git git init -q
git config user.name "%GH_USER%"
git config user.email "%GH_USER%@users.noreply.github.com"
git add .

echo [3/4] Committing files ...
git commit -m "Longzihu digital twin city web release" -q
git branch -M main
git remote remove origin 2>nul
git remote add origin "https://%GH_USER%:%GH_TOKEN%@github.com/%GH_USER%/%GH_REPO%.git"

echo [4/4] Uploading 96 MB, please wait 1-5 minutes ...
git push -u origin main
set PUSH_RC=%ERRORLEVEL%
git remote set-url origin "https://github.com/%GH_USER%/%GH_REPO%.git"

echo.
if "%PUSH_RC%"=="0" goto DONE
echo [ERROR] Upload failed. See message above.
goto END

:FAIL
echo [ERROR] Repository creation failed. GitHub response:
type _gh_create.json
del _gh_create.json
goto END

:DONE
echo ============================================================
echo   DONE! Private repository:
echo   https://github.com/%GH_USER%/%GH_REPO%
echo ============================================================
echo.
echo   Next: dash.cloudflare.com - Workers ^& Pages - Create
echo   - Pages - Connect to Git - select this repository.
echo   Build command: empty    Build output directory: /
echo.

:END
echo.
pause
