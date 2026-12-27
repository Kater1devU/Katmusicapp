# Kat: app nghe nhạc cá nhân (Android, bản máy tính đang làm)

Trả lời bằng tiếng Việt. App chỉ dùng cho một người, trên điện thoại riêng (màn hình 144 Hz).
Fork từ github.com/henrywizzrd/zyx (MIT), đã bỏ Supabase, cộng đồng, ủng hộ, thông tin tác giả.
Dữ liệu nằm trên máy. Ai muốn thì đăng ký tài khoản để đồng bộ các máy qua project Supabase của chủ app (từ 27/12, xem phần "Đồng bộ"). Không đăng nhập thì app chạy y như cũ. Bản máy tính Windows đang ở mức chạy thử, xem phần "Bản máy tính".

Cập nhật: 27/12/2026, tới bản có Thuyền câu cá, Khinh khí cầu, trang trí theo mùa và vỏ máy tính.

## Công nghệ

Expo SDK 58, React Native 0.88.1, TypeScript, Reanimated 4.7.1, react-native-worklets, Skia 2.14.0, Gesture Handler 3.3, expo-audio.
Package `com.kat.music`, scheme `kat://`.

`AGENTS.md` là file mẫu chung của Expo. Có hai điểm **không đúng** với dự án này:
- App không dùng Expo Router và không có `src/app/`. Điều hướng tự viết ở `src/nav/`, trang khai báo trong `Page` (`src/nav/Nav.tsx`) và vẽ trong `App.tsx`.
- Không build bằng EAS, xem phần dưới.

## Kiểm tra và build

```bash
npx tsc --noEmit                      # bắt buộc sạch lỗi
npx expo export --platform android    # đóng gói thử JS
```

- APK build trên GitHub Actions (`.github/workflows/apk.yml`), khoảng 40 phút, khi push lên `main` của Kater1devU/Katmusicapp.
- Không build APK trên máy: ổ C thiếu dung lượng.
- Không sửa thư mục `android/` (sinh ra lúc prebuild). Code Android nằm ở `plugins/` (config plugin ghi file) và `modules/kat-lock/` (module Kotlin).
- `patches/` vá expo-audio, react-native, react-native-audio-api bằng patch-package. Nâng phiên bản các gói này thì phải kiểm tra lại patch.

## Cách làm việc

- Chỉ commit và push khi chủ app nói "build".
- Báo rõ phần nào đã thử trên điện thoại thật, phần nào chưa.
- Không dùng texture, logo, font, nhân vật của Mojang. Mọi hình "Khối vuông" và hai nhân vật đều tự vẽ.
- Không đưa file âm thanh của bên thứ ba vào code.
- Không thêm cách vượt kiểm tra bot của YouTube (PoToken giả, chèn cookie đăng nhập).
- Không khoá chức năng hay đồ trang trí theo thời gian nghe.
- Chữ trên giao diện nằm ở `src/i18n/strings.ts`, thêm vào **cả** khối tiếng Việt và tiếng Anh.

### Đã bỏ theo yêu cầu, đừng thêm lại

- Âm thanh nền (lửa, mưa...)
- Cửa hàng trang trí
- Mục "Cảnh" trong trang Giao diện (đổi cảnh bằng thẻ trên kệ theme)
- Theme "thuần Minecraft"

## Giao diện khối vuông

### Theme

"Khối vuông" không phải style riêng: nó là `style: 'glass'` cộng `preset: 'blocks'`. Cảnh nằm ở `theme.effects.blocksScene`.

| Cảnh | Tên | Ghi chú |
|---|---|---|
| `cabin` | Nhà gỗ | Có công tắc Ánh sáng hoàng hôn (`blocksSunset`) |
| `cave` | Hang pha lê | |
| `snow` | Rừng tuyết | |
| `sakura` | Vườn anh đào | |

- Kệ theme: `src/components/ThemeShelf.tsx`. Bấm thẻ thì gọi `setBlocksTheme(scene)` trong `src/theme/ThemeProvider.tsx`.
- Ảnh cảnh và màu nút: `src/theme/effects/blocks.ts`. Phần chuyển động: `src/theme/effects/Ambient.tsx`.
- `src/theme/effects/blocksScenes.ts` do chương trình sinh ra, không sửa tay.
- Kiểm tra đang ở theme này: `theme.style !== 'cartoon' && theme.preset === 'blocks'`.
- Bật đếm ngày yêu (`useLove()` khác null) thì nhân vật nữ xuất hiện ở 3 cảnh mới, 3 player mới và trang đếm ngày. Nhà gỗ và phòng lò sưởi chưa có.

### Kiểu player

Danh sách ở `src/player/looks.ts`. Đổi trong Cài đặt → Kiểu player. Sáu kiểu khối vuông:

| Look | Tên | File |
|---|---|---|
| `fireplace` | Lò sưởi | `src/screens/FireplacePlayer.tsx`, sân khấu 390 × 844 |
| `cart` | Xe mỏ | `src/screens/BlockPlayers.tsx` |
| `boat` | Thuyền câu cá | `src/screens/BlockPlayers.tsx` |
| `balloon` | Khinh khí cầu | `src/screens/BlockPlayers.tsx` |
| `disco` | Sàn nhảy | `src/screens/BlockPlayers.tsx` |
| `chest` | Rương đồ | `src/screens/BlockPlayers.tsx` |

Cả sáu chỉ có bố cục dọc. Đã tự chọn một kiểu khác `fireplace` thì đổi cảnh vẫn giữ kiểu đó (`BLOCK_LOOKS`).

**`BlockPlayers.tsx`**, phần dùng chung:
- `useBlockPlayer()`: gom trạng thái phát nhạc, lời, và `clock` (ms). `clock` chạy khi nhạc phát, chậm dần rồi đứng khi tạm dừng.
- `Px`: chữ pixel. `Key`: nút khối. `TimeBar`: thanh thời gian kéo được. `Sung`: câu đang hát. `Book`: lời bài hát dạng cuốn sách.
- `Head`, `Buttons`, `Extras`: các hàng nút.

**Phần hình nằm riêng ở `src/screens/BlockScenes.tsx` và `src/screens/BlockTrips.tsx` (thuyền, khinh khí cầu)**: mỗi player là **một** canvas Skia, mọi thứ chuyển động được vẽ trong một lần. `BlockPlayers.tsx` chỉ còn chữ và nút, đứng yên. Đừng thêm `useAnimatedStyle` chạy liên tục vào năm player này: bản cũ có hơn chục lớp như vậy và bị tụt khung hình.

**Từng player:**
- **Xe mỏ (`CartScene`):** shader `LAND` vẽ trời, sao, mặt trời, mặt trăng, mây, núi xa và đường ray (hai dải ảnh lặp vô tận, có bản ngày và đêm). `nightAt` và `duskAt` quyết định trời tối hay hoàng hôn theo vị trí trong bài. Bấm xe thì xe nhảy.
- **Thuyền câu cá (`LakeScene`):** shader `WATER` vẽ trời, bờ hồ, mặt nước phản chiếu và phần nước cắt ngang bên dưới (cá, rong, bong bóng). Trời đi từ sáng tới đêm theo vị trí trong bài. Ảnh bìa là cánh diều. Bấm thuyền thì cá nhảy.
- **Khinh khí cầu (`SkyScene`):** shader `CLIMB` vẽ bầu trời theo độ cao = vị trí trong bài: thung lũng, tầng mây, hoàng hôn, sao và cực quang. `NEAR` là mây bay phía trước. Giỏ (`basket`) vẽ trước quả bóng để dây chui sau cổ bóng (`ropesY`). Bấm vào thì lửa cháy lên.
- **Sàn nhảy (`DiscoScene`):** shader `HALL` vẽ ảnh phòng, 3 lớp ô sàn đổi theo `BEAT` (520 ms cố định, **không** theo nhịp thật của bài), 3 chùm đèn; phía trên là đĩa than chứa ảnh bìa.
- **Rương đồ (`DancersBox` cho hai nhân vật):** lưới 6 cột. Ô đồ là các bài tiếp theo (`jumpTo`), 10 trái tim là âm lượng, thanh kinh nghiệm là thời gian.

**Hình và số đo:**
- Ảnh ở `assets/players/`. Icon pixel là `i-*.webp`.
- `src/screens/blockPlayersData.ts` do chương trình sinh ra: kích thước ảnh, hàng đường ray, chỗ đặt xe, vị trí chân nhân vật. Thay ảnh khác cỡ thì phải sửa số tương ứng.
- Câu đang hát (`Sung`) có thể dài hai dòng. Ở Xe mỏ nó nằm giữa bảng tên (`signEnd`, đo bằng `onLayout`) và đầu nhân vật (`heads`); ảnh bìa `S` tự nhỏ lại để chừa chỗ. Đổi cỡ bảng tên thì phải thử lại với câu hai dòng.
- Font pixel: `PIXEL_FONT` (`KatPixel`, là VT323, giấy phép OFL), có tiếng Việt.

**Thêm một kiểu player mới** thì sửa đủ các chỗ:
1. `PlayerLook` trong `src/theme/types.ts`
2. `LOOKS` trong `src/theme/ThemeProvider.tsx`, và `BLOCK_LOOKS` nếu là kiểu khối vuông
3. `PLAYER_LOOKS`, `LOOK_NAME` trong `src/player/looks.ts`, và `SIDEWAYS` nếu có bố cục ngang
4. `setInk` và `LookBody` trong `src/screens/NowPlayingScreen.tsx`
5. Tên trong `src/i18n/strings.ts`

### Trang trí theo mùa (chỉ theme Khối vuông)

- `src/data/seasons.ts`: các dịp, ngày bắt đầu và kết thúc, âm lịch Việt Nam tự tính (`lunar`). `seasonOn(ngày)` trả về dịp của một ngày.

| Dịp | Thời gian |
|---|---|
| `tet` | 23 tháng Chạp tới mùng 7 (âm lịch) |
| `valentine` | 11 tới 14/2 |
| `moon` | mùng 9 tới 16 tháng Tám (âm lịch) |
| `halloween` | 25 tới 31/10 |
| `xmas` | 12 tới 26/12 |
| `newyear` | 29/12 tới 2/1 |

- Chọn tay ở Giao diện → Trang trí theo mùa (`src/components/SeasonRow.tsx`): Tự động, Tắt, hoặc một dịp cố định.
- `src/theme/effects/Season.tsx`: `SeasonDecor` là ảnh treo ở mép trên (`assets/seasons/`), `SeasonAir` là hạt bay (hoa mai, tim, đèn trời, dơi, tuyết, pháo hoa). Hạt của mùa **thay** tuyết hoặc cánh hoa của cảnh, không vẽ chồng.
- Ảnh treo chừa trống góc trái trên cho chữ KAT. `glass/backdrop.tsx` cũng vẽ ảnh này để kính khúc xạ đúng.

### Nhân vật chuyển động

`src/components/MotionSprite.tsx` phát tấm ảnh nhiều tư thế, chạy tới rồi chạy lui:
- `MotionSprite`: shader nội suy giữa hai tư thế để mượt ở 144 Hz. Dùng cho cảnh nền và trang đếm ngày.
- `SpriteRect`: cũng shader đó nhưng nằm trong canvas có sẵn. Dùng cho các player khối vuông. Mỗi ảnh nhân vật cần thêm ảnh `*-motion.webp` và số `reach` trong `blockPlayersData.ts`; làm lại ảnh thì phải làm lại cả hai.
- `useGpuImage`: nạp ảnh thành texture, lần lượt từng tấm.
- `PlainSprite`: ảnh thường, 30 tư thế mỗi giây. Chỉ là đường dự phòng của `MotionSprite`.

`src/player/fullClock.ts` là đồng hồ chạy theo tần số màn hình. **Không** cho nó tự giảm nhịp khi hụt khung: bản cũ làm vậy và hình bị tụt nửa nhịp suốt một phút rồi mới lên lại. Chỉ khi dưới 25 hình/giây liền 3 giây thì `MotionSprite` chuyển sang `PlainSprite` cho tới khi mở lại app.

### Quy tắc hiệu năng

- Chuyển động chạy trên luồng giao diện (Reanimated). Không `setState` theo từng khung hình.
- Không vẽ lại shader toàn màn hình mỗi khung: kính mờ phía trên sẽ phải làm mờ lại theo. Ưu tiên dịch chuyển ảnh có sẵn. Ngoại lệ: các player khối vuông, vì phía trên chúng không có kính mờ.
- Player vẽ bằng canvas phải được gỡ khỏi màn hình khi đóng (`gpuSV` trong `PlayerTransition.tsx`).
- Số đo khung hình nằm ở Cài đặt → Nhật ký, các dòng `perf`.
- `useImage` của Skia trả về ảnh **chưa giải nén**. Ảnh lớn đưa vào shader phải giải nén và chép lên GPU một lần trước, như `useGpuImage` trong `MotionSprite.tsx`.
- Thời gian phát đổi 2 lần mỗi giây. Chỉ đọc `useProgress()` trong component nhỏ (như `TimeBar`, `ShareFeed`), không đọc ở component player, vì cả player sẽ vẽ lại theo.
- Đóng player hoặc bật "giảm chuyển động" thì hình phải đứng yên. Trong 3 player mới, tạm dừng nhạc cũng vậy.

### Hình được dựng từ đâu

Cảnh và nhân vật do một chương trình dựng 3D riêng (C và Python) tạo ra. Chương trình đó **không nằm trong repo này**. Từ repo chỉ sửa được bố cục, màu phủ, chuyển động và ghép ảnh có sẵn; muốn góc nhìn, tư thế hay cảnh mới thì cần chương trình dựng hoặc ảnh mới.

## Đồng bộ điện thoại và máy tính

| Việc | File |
|---|---|
| Bảng, quyền, hàm trên Supabase (chủ app tự dán vào SQL Editor) | `supabase/kat.sql` |
| So thư viện với lần đồng bộ trước, gửi, nhận | `src/data/sync/local.ts` |
| Đăng ký, đăng nhập, gọi máy chủ, mã liên kết | `src/data/sync/cloud.ts` |
| Khi nào chạy, trạng thái | `src/data/sync/index.ts` (`startSync`, `useSync`) |
| Trang trong Cài đặt | `src/screens/SyncScreen.tsx` |

- Địa chỉ project dùng chung nằm sẵn trong `src/data/sync/home.ts` (`url` và khoá publishable, chủ app tự điền, **đừng ghi đè file này**). Có rồi thì người dùng chỉ việc đăng ký; để trống thì app hỏi địa chỉ.
- Không dùng thư viện supabase-js, chỉ gọi thẳng 2 hàm `kat_pull` và `kat_push`.
- Chỗ khác trong app **không cần biết** có đồng bộ: `look()` tự so và ghi lại thay đổi vào bảng `sync_items`. Thêm loại dữ liệu mới thì sửa `here()`, `dataOf()`, `takeItems()` và danh sách `kind` trong SQL. Cài đặt nhỏ thì chỉ cần thêm khoá vào `KV`.
- Bản sửa sau thắng, tính theo giờ máy đã sửa. Đọc dữ liệu lỗi thì bỏ qua, không bao giờ hiểu là "đã xoá hết".
- Giữ riêng từng máy: nhạc đã tải, âm lượng, theme, player, ảnh lấy từ máy.
- **Không bao giờ** đưa khoá secret (`sb_secret_`) hay mật khẩu vào code. Địa chỉ và khoá publishable người dùng nhập trong app.
- Supabase phải tắt Confirm email (hộp thư có sẵn chỉ gửi cho thành viên project), bật Allow new users to sign up.
- Trên Windows phiên đăng nhập được khoá theo tài khoản Windows (`safeStorage`, file `login.bin`).

## Bản máy tính (Windows, chạy thử)

Là bản web của chính app này, chạy trong vỏ Electron. Không có mã giao diện riêng: sửa app thì cả hai bản cùng đổi.

| Phần | Ở đâu |
|---|---|
| Cửa sổ, tải mạng, đọc file | `desktop/main.js` |
| Cơ sở dữ liệu và file cho app | `desktop/preload.js` (`window.katDesktop`) |
| App nhìn thấy vỏ qua | `src/desktop/bridge.ts` (`desktop`, `plainWeb`, `viaShell`, `isLocalFile`) |
| Thay module chỉ có trên điện thoại | `src/desktop/fileSystem.ts`, `sqlite.ts`, `maskedView.tsx`, khai báo trong `metro.config.js`, chỉ áp dụng khi build web |
| Cột của cửa sổ rộng (từ 820 px): thanh bên, trang, player luôn mở | `src/desktop/Frame.tsx` (`useColumns`) |
| Thanh bên thay cho dock | `src/desktop/Sidebar.tsx` |
| Phím tắt, Escape, lùi trang, đánh thức phần bị ẩn | `src/desktop/Keys.tsx` |
| Âm lượng riêng của app | `src/desktop/volume.ts` (nhớ mức, phím), `VolumeCorner.tsx` (nút loa cho player không có thanh âm lượng), `src/player/userVolume.ts` (mọi thanh âm lượng dùng chung) |
| Khởi động | `src/boot.ts` (điện thoại), `src/boot.web.ts` (máy tính) |

```bash
node desktop/prepare.js                      # đóng gói giao diện vào desktop/web
cd desktop && npm ci && npm start            # chạy thử
npm run dist                                 # ra thư mục desktop/out/win-unpacked
```

- Build trên GitHub: Actions → "Kat desktop" → Run workflow. Chỉ chạy khi bấm, không chạy theo push.
- Nhạc tải về và cài đặt nằm trong `KatData` cạnh `Kat.exe`, không ghi vào ổ C.
- `Platform.OS === 'web'` đúng cả trên máy tính. Muốn nói "trang web thường, không có vỏ" thì dùng `plainWeb`.
- Bố cục: trên máy tính `landscape` luôn là false, các trang dùng kiểu dọc ở mọi bề rộng. Trong trang thì lấy cỡ bằng `usePaneSize()` hoặc `useScreenSize()`, **đừng** dùng `useWindowDimensions()` (đó là cả cửa sổ, chỉ đúng trong Modal).
- Không nhớ toạ độ tuyệt đối đo từ `onLayout`: trên web nó chỉ báo khi **cỡ** đổi, không báo khi vị trí đổi. Nhớ chiều cao rồi tính ra vị trí.
- `src/boot.web.ts` sửa các khác biệt của trình duyệt ở một chỗ: ô nhập và svg bị nền kính đè lên, đo sai qua lớp bọc `display: contents` của gesture-handler, cài đặt tắt chuyển động của Windows, kéo hàng ngang bằng chuột.
- Trên web mỗi canvas Skia có GPU riêng, nên texture không dùng chung được (`SHARED_GPU` trong `MotionSprite.tsx`).
- Chế độ âm thanh dùng Web Audio (`elementSource` trong `fxEngine.ts`).

- Vị trí trong bài (`ShareFeed` trong `BlockPlayers.tsx`) phải nhích theo từng khung hình. Trước 27/12 nó nhảy nửa phần trăm một lần, khinh khí cầu giật mỗi giây.
- Khung vẽ Skia trên máy tính là bản riêng `src/desktop/skiaView.tsx` (khai báo trong `metro.config.js`): giữ lại kết nối GPU, hiệu ứng đã dịch và ảnh đã nạp để dùng cho player sau. Bản gốc của thư viện làm lại từ đầu mỗi lần, đổi player đứng hơn 1 giây.
- Ảnh để vẽ được giải nén ở luồng riêng và nhớ lại: `src/desktop/webImages.ts` (`useWebImage`). Dùng `useGpuImage` hoặc `usePicture`, đừng gọi thẳng `useImage` cho ảnh lớn.
- Bộ chọn player trên máy tính dùng ảnh chụp sẵn `assets/looks/*.webp` (`src/desktop/LookPicture.tsx`). Thêm hoặc đổi player thì chụp lại ảnh.
- YouTube trả ảnh xám 120 × 90 khi video thiếu cỡ ảnh đó. Trình duyệt coi là ảnh thật, `Cover.tsx` (`isGreyDots`) mới bỏ qua và thử cỡ khác.
- `<Image source={require(...)}>` với `StyleSheet.absoluteFill` phải kèm `width: '100%', height: '100%'`, nếu không ảnh giữ cỡ gốc và bị cắt.
- Ảnh vẽ cho điện thoại (3 pixel một điểm) bị thu nhỏ nhiều trên máy tính: dùng `FINE` (MotionSprite.tsx) khi vẽ, nếu không sẽ lấp lánh khi trôi chậm.
- `pageX`, `absoluteX` tính từ mép cửa sổ, không phải mép player. Trong player phải trừ `usePlayerLeft()`, hoặc dùng `e.x` của cử chỉ. Quên trừ thì mọi cú bấm đều ra mép phải (đã làm hỏng tua nhạc ở Lò sưởi và bộ chọn player).
- Phím tắt: cách (phát/dừng), Ctrl+←/→ (đổi bài), Ctrl+↑/↓ (âm lượng), M (tắt tiếng), Ctrl+F (tìm).
- Yêu cầu mạng đi qua `ask()` trong `desktop/main.js` (không dùng `net.fetch`: nó chặn yêu cầu có `Origin`). Nhạc YouTube được tải từng khúc trong `inPieces()`.

Còn thiếu: cảnh nền bản ngang, thu xuống khay, chọn ảnh nền và ảnh hồ sơ (đang là link tạm), kính khúc xạ (đang dùng kính mờ), chuyển thư viện từ điện thoại sang.

## Các phần khác

| Phần | Ở đâu |
|---|---|
| Trình phát, hàng đợi | `src/player/PlayerProvider.tsx` |
| Đếm ngày yêu | `src/screens/LoveScreen.tsx`, `src/data/love.ts`, `LoveCouple`, `LoveParty`, `LoveCard` |
| Widget | `plugins/withKatWidget.js`, `modules/kat-lock/`, `src/player/widget.ts` |
| Đĩa than trên màn hình khoá | `src/screens/LockDisc.tsx`, `src/player/lockDisc.ts` |
| Chế độ âm thanh kiểu khối | `src/components/deck/blocks.tsx` |
| Cân bằng âm lượng | `src/player/loudness.ts` |
| Thời tiết thật ở cửa sổ | `src/player/weather.ts`, `src/components/WeatherCity.tsx` |
| Đồng hồ tập trung, lắc đổi bài | `src/player/focus.ts`, `src/player/shake.ts` |
| Màn hình chờ khi sạc | `src/screens/useStandby.ts` |
| Chia sẻ lời thành ảnh | `src/screens/ShareCard.tsx` |

- **Widget:** tên bài và ảnh gửi bằng `pushWidget()` ngay trong `PlayerProvider` lúc đổi bài. Đừng chuyển vào `useEffect`: khi app chạy nền, React có thể hoãn vẽ lại và timer ngủ, widget sẽ đứng ở bài cũ.
- **Màn hình khoá:** trên máy kiểu Xiaomi phải bật quyền "Hiển thị trên màn hình khoá". Lớp này là View thường, không phải Modal, vì Modal không hiện được trên màn hình khoá.
- **Màn hình bị dựng lại:** dịch vụ phát nhạc giữ tiến trình sống, nên Android có thể bỏ màn hình rồi dựng lại trong khi biến ở cấp module vẫn giữ giá trị cũ. `src/nav/freshScreen.ts` đặt lại các biến đó. Thêm biến module kiểu "đang mở / đang ẩn" thì thêm vào đây. `plugins/withStableActivity.js` khai báo để tai nghe Bluetooth không làm dựng lại màn hình.
- **Thêm lựa chọn vào `Theme`** thì phải thêm giá trị mặc định trong `src/theme/defaultTheme.ts`: lúc mở app, `merge()` chỉ giữ các trường có ở đó, thiếu là mất lựa chọn sau mỗi lần mở lại.
- **Trending** chỉ có bảng tuần, đọc từ YouTube Music, có thể trống.

## Tình trạng

Chủ app đã xác nhận trên điện thoại (27/12): widget đổi bài, Bluetooth không còn làm app khởi động lại, các player khối vuông hết tụt khung hình.

**Chưa xác nhận trên điện thoại:**
- Thuyền câu cá, Khinh khí cầu, trang trí theo mùa (mới thử trên bản chạy trình duyệt).
- Cảnh Hang pha lê, Rừng tuyết, Vườn anh đào bị trả về Nhà gỗ sau khi mở lại app: đã sửa ở `defaultTheme.ts`.
- Lyric ở Xe mỏ không còn đè lên bảng tên.

**Bản máy tính** đã thử trong môi trường ảo Linux với bài có sẵn trên máy: phát, tự chuyển bài, 8D, Nhà hát, Dưới nước, lưu dữ liệu. Trên máy Windows của chủ app (27/12): phát YouTube, lời bài hát và gợi ý tìm kiếm chạy được; giao diện bản 0.1 lỗi nhiều, bản 0.2 đã làm lại bố cục; bản 0.2.1 sửa bộ chọn player, tua nhạc ở Lò sưởi, thêm âm lượng, khung Lò sưởi vừa mọi cỡ cửa sổ; bản 0.2.2 sửa khinh khí cầu giật (đã xác nhận); bản 0.3.0 đổi player mượt, bỏ menu Alt, đồng bộ tài khoản (mới thử với máy chủ giả lập, chưa thử với Supabase thật).

Gợi ý đã nêu, chưa chọn: sao lưu và khôi phục dữ liệu, mở lại đúng bài đang nghe dở, báo thức bằng nhạc, lặp một đoạn, nhạc có sẵn trong máy, rương kỷ niệm theo bài. Cũ hơn: nhắc ngày kỷ niệm, widget đếm ngày, đổi trang phục nhân vật, "bài hát của chúng mình", nhân vật nhảy theo nhạc, thêm bạn gái vào phòng lò sưởi.
