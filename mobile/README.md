# Bojo na Androida i iPhone'a

Aplikacja ma te same ekrany co bojo.pl: bierze je prosto z `frontend/src`, więc zmiana na stronie
trafia do aplikacji przy następnym wydaniu, bez pisania jej drugi raz. Plan i koszty:
[docs/aplikacje-mobilne-plan.md](../docs/aplikacje-mobilne-plan.md).

**Do sklepów nic nie poszło.** Wszystko, co da się przygotować bez kont w sklepach, jest gotowe.

## Wgranie na własny telefon (bez kont w sklepach)

Pliki robi GitHub: Actions → **„Aplikacja (Android)”** albo **„Aplikacja (iPhone)”** → ostatni
zielony przebieg → *Artifacts* na dole strony. Trzeba być zalogowanym na GitHubie. Pobiera się ZIP, w środku jest plik.

> Ta wersja łączy się z **prawdziwą bazą bojo.pl**. Mecz założony w aplikacji zobaczą inni.

**Android:** otwórz `bojo-android.apk` na telefonie i zgódź się na instalację z tego źródła.

**iPhone bez Maca** (Linux albo Windows): program [iloader](https://github.com/nab138/iloader/releases/latest),
iPhone na kablu, zaloguj się Apple ID, wybierz telefon, *Import IPA*, wskaż `bojo-iphone.ipa`. To
program spoza Apple i wpisujesz w nim hasło, więc lepiej użyć osobnego Apple ID. Potem na iPhonie:
Ustawienia → Ogólne → VPN i zarządzanie urządzeniem → zaufaj, oraz
Ustawienia → Prywatność i ochrona → Tryb dewelopera → włącz.

<details><summary>Ubuntu 20.04 (na 22.04 i nowszym wystarczy zainstalować plik .deb)</summary>

```bash
sudo add-apt-repository ppa:flatpak/stable && sudo apt update && sudo apt install flatpak
flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo
flatpak install --user -y flathub org.gnome.Platform//46
wget -O iloader.deb https://github.com/nab138/iloader/releases/latest/download/iloader-linux-amd64.deb
dpkg-deb -x iloader.deb ~/iloader
cat > ~/iloader/start.sh <<'KONIEC'
flatpak run --user --command=$HOME/iloader/usr/bin/iloader --env=WEBKIT_DISABLE_DMABUF_RENDERER=1 \
  --filesystem=home --filesystem=/run/usbmuxd --share=network --share=ipc --socket=x11 --device=all \
  --talk-name=org.freedesktop.secrets org.gnome.Platform//46
KONIEC
bash ~/iloader/start.sh
```

</details>

**iPhone z Makiem:** `npm ci` w `frontend/` i w `mobile/`, potem w `mobile/`:
`node scripts/wartosci-publiczne.mjs && npm run sync && npx cap open ios`. W Xcode: App → Signing →
wybierz swoje Apple ID (Team), podłącz telefon, ▶.

Na darmowym Apple ID aplikacja działa **7 dni**, potem wgrywasz ją jeszcze raz.

### Bojo Test: zmiany w kodzie same pojawiają się na telefonie

Druga aplikacja obok prawdziwej. Przy każdym uruchomieniu pobiera najnowsze ekrany, więc po zmianie
w kodzie wystarczy ją zamknąć i otworzyć (kilka minut po wysłaniu zmian). Bez sieci używa wersji z paczki.

1. Raz, w ustawieniach repo: Settings → Pages → Deploy from a branch → `bojo-test`, folder `/ (root)`.
   Strona `https://fpudelko.github.io/bojo-app/` jest publiczna, ale są na niej te same ekrany co na bojo.pl.
2. Wgraj `bojo-test-android` albo `bojo-test-iphone` z Artifacts, tak jak wyżej. Na darmowym Apple ID
   nadal trzeba to powtarzać co 7 dni.

Zmiany w `android/` i `ios/` wymagają ponownego wgrania. Ekrany wystawia `aplikacja-bojo-test.yml`
po zmianach na `master` i gałęziach `claude/**`, czyli telefon pokazuje ostatnią wysłaną.
**Do sklepu ten wariant nie idzie**: Apple nie pozwala tak podmieniać aplikacji.

### Czego w tych wersjach nie sprawdzisz

| Co | Dlaczego | Co odblokowuje |
|---|---|---|
| Powiadomienia | wymagają kluczy Apple i Google | konta w sklepach |
| Link z WhatsAppa otwiera aplikację | wymaga kont i zmiany domeny | konta w sklepach |
| Logowanie Google | Supabase nie zna adresu powrotu | jedno ustawienie, niżej |

**Logowanie Google:** Supabase → Authentication → URL Configuration → Redirect URLs → dodaj
`pl.bojo.app://auth/callback` i `pl.bojo.test://auth/callback`. Logowanie mailem i hasłem działa bez tego.

## Co zrobić, gdy zapadnie decyzja

Konta, klucze, teksty i wysłanie krok po kroku: [docs/aplikacje-sklepy.md](../docs/aplikacje-sklepy.md).

Repo jest publiczne: kluczy, haseł i plików do podpisywania nie wolno tu commitować.

## Praca nad aplikacją

Node 24 (wymaga go Capacitor) i zależności w `frontend/` oraz `mobile/` (`npm ci` w obu).

```bash
npm run dev          # w przeglądarce
npm run typecheck && npm test && npm run build
npm run sync         # przebuduj ekrany i włóż do projektów natywnych
../scripts/stos-bez-dockera.sh && node testy/przejscie.mjs   # przejście po ekranach (baza lokalna)
node scripts/ikony.mjs && npx capacitor-assets generate --ios --android   # po zmianie logo
```

| Gdzie | Co |
|---|---|
| `vite.config.ts` | podmienia moduły strony na natywne i `window.location.origin` na bojo.pl |
| `src/trasy.ts` | które ekrany są w aplikacji; reszta otwiera się w przeglądarce |
| `src/next/` | zamienniki `next/link`, `next/navigation` i reszty |
| `src/podmiany/` | logowanie przez przeglądarkę systemową, push, brak service workera |
| `src/natywne.ts` | udostępnianie, schowek, lokalizacja, pliki, przycisk wstecz, linki |
| `android/`, `ios/` | projekty natywne, edytowane ręcznie (uprawnienia, linki, podpis) |

Ekran w `frontend/src` nie powinien pytać „czy jestem w aplikacji”. Różnicę chowaj w podmianie.
Lista adresów otwieranych w aplikacji żyje w dwóch miejscach (`frontend/src/lib/linkiAplikacji.ts`
i `AndroidManifest.xml`), zgodności pilnuje `linkiAplikacji.test.ts`.
