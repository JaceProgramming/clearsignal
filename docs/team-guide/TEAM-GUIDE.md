# Signal in the Noise: team guide (English)

**Live app:** https://signal-in-the-noise.simjae325.workers.dev

## 1. What we built, in one sentence
A security dashboard that reads thousands of server log lines, throws away about 99% of the harmless ones with simple rules, and sends only the one suspicious "attack story" to an AI, which explains it in plain English.

**Who it is for:** small companies and solo developers who have no security team (no "SOC") to watch their logs.

## 2. Words you need

| Word | Plain meaning |
|---|---|
| **Log** | A diary line the server writes for every request: time, IP address, user, page, result. |
| **Noise / signal** | Noise = the thousands of normal log lines. Signal = the few lines that show an attack. |
| **Credential stuffing** | An attacker takes leaked username/password lists and tries them on a login page very fast, hoping some still work. |
| **API key** | A secret code a program uses to talk to a service. If stolen, someone else can use it. |
| **Privilege escalation** | An attacker turns a normal account into an admin account. |
| **Bulk export** | Downloading a large amount of data at once, often the attacker's final goal. |
| **Rule engine (Stage 1)** | Plain code with fixed rules, like "more than X failed logins from one IP in 60 s". No AI. Fast, free, same result every time. |
| **Attack chain** | Several suspicious events linked by the same IP or user, in time order. It turns scattered alerts into one story. |
| **AI / LLM (Stage 2)** | Gemini 3.1 Flash-Lite (Google), a low-cost AI model that reads the chain and explains it. |
| **Token** | The unit AI is billed in (roughly a piece of a word). Fewer tokens = cheaper and faster. |
| **MITRE ATT&CK** | A public catalogue of attack techniques. Tags like "T1110.004" name the technique used. |
| **Contain** | Stop the attack: block the attacker's IP and cancel the stolen key. |
| **WAF / Nginx rule** | Firewall rules that block traffic. WAF = web application firewall (here in Cloudflare format). Nginx = a common web server. |
| **403 BLOCKED** | The web code for "forbidden". After containment, the attacker's requests get 403. Normal users still get 200 (OK). |
| **Cached / live** | Cached = a prepared AI answer stored in the app. Live = a real AI call. The online app always runs **cached**; live works only on a team member's own computer with their own key, so nobody spends money by visiting the site. |
| **Cloudflare Workers / deploy** | The hosting service the app runs on. Deploy = put a new version online. |

## 3. How it works
1. **Pick a scenario and press Simulate Attack.** Three fake (synthetic) log sets are built in:
   - **A: Credential stuffing:** 1,240 lines. Story: password guessing → login from the attacker's IP → bulk data export.
   - **B: API key abuse:** 1,180 lines. Story: one key used from many IPs → privilege escalation → bulk data export.
   - **Normal traffic:** 1,050 lines, no attack.
2. **Stage 1 filters.** Five rules check every line. The funnel on screen shrinks: **1,240 → 16 suspicious → 1 chain (98.7% dropped).**
3. **Stage 2 explains.** Only the 16 suspicious lines and the chain summary go to the AI, never all 1,240. It returns what happened, MITRE tags and a risk score (A: 92, B: 88).
4. **Storyboard.** The chain is shown as cards in time order. Click a card to see the original log lines behind it.
5. **Cost badge.** Sending everything to the AI ≈ 71,000 tokens; sending only the chain ≈ 1,330 tokens. That is **~54× fewer tokens, ~20× cheaper** (an estimate, marked "est.").
6. **Contain.** A drawer shows ready-made Nginx and WAF block rules and key-revoke commands. Confirm, and the status changes from **ACTIVE BREACH** to **CONTAINED**; the attacker's next requests appear as **403 BLOCKED**.
7. **Report.** Download an incident report (Markdown file).
8. **Normal traffic → Run Stress Test.** 0 chains, **ALL CLEAR**, and the AI is not called at all (cost 0).
9. **Upload.** You can also upload your own JSON or CSV log file (up to 2 MB).

**Important:** Contain does not block a real server. It is a demo screen; the rules are real text you could copy into a firewall.

## 4. Does it really work?
Checked on the live app:

| Scenario | Raw → suspicious | Dropped | Chains | AI |
|---|---|---|---|---|
| A Credential stuffing | 1,240 → 16 | 98.7% | 1 | cached, risk 92 |
| B API key abuse | 1,180 → 14 | 98.8% | 1 | cached, risk 88 |
| Normal | 1,050 → 0 | 100% | 0 | not called |

- These numbers match the design document exactly and are checked by automatic tests. No number on screen is typed in by hand; the app computes all of them.
- Full flow checked in a browser: Simulate → ACTIVE BREACH → Contain → CONTAINED → 403 BLOCKED; Normal → ALL CLEAR.
- **Not tested yet:** a live AI call with a real key (so always demo in **cached** mode), and the layout on a 1920×1080 projector.

## 5. How we built it
- **Before the event (allowed):** only instructions and guides: project rules for the AI coding assistant, design documents, automatic safety checks, and a clickable design mock-up.
- **During the event:** all app code was written in about 60 minutes by **Claude Code** (an AI coding assistant), running as **three sessions in parallel**, each in its own copy of the project:
  - **engine:** fake datasets, the 5 rules, the chain builder, the API.
  - **ui:** the dashboard screen.
  - **respond:** the AI step, cost badge, block rules, report, 403 stream.
  - A fourth **coordinator** session merged the work, ran the checks and tested the live site.
- **Tech:** Next.js + TypeScript + Tailwind CSS, hosted on Cloudflare Workers (via vinext), AI model Gemini 3.1 Flash-Lite (live only on a local computer).

## 6. For slides and video
- **Demo order (2 min):** A → Simulate Attack → watch the funnel → open a storyboard card → point at the cost badge → Contain → 403 BLOCKED → switch to Normal → Run Stress Test → ALL CLEAR.
- **Key message:** "Rules do the cheap filtering, AI does the explaining. 99% less noise, ~54× fewer tokens."
- Refresh the page before recording. Read numbers from the screen; don't round them differently.
- Say "cached AI answer" honestly if asked; don't claim it blocks real servers.

# Signal in the Noise: 팀 가이드 (한국어)

**배포 주소:** https://signal-in-the-noise.simjae325.workers.dev

## 1. 한 문장으로
서버 로그 수천 줄을 읽어 무해한 줄 약 99%를 간단한 규칙으로 버리고, 남은 **공격 이야기 하나만** AI에게 보내 쉬운 말로 설명하게 하는 보안 대시보드입니다.

**대상:** 로그를 지켜볼 보안팀(SOC)이 없는 작은 회사와 1인 개발자.

## 2. 꼭 알아야 할 용어

| 용어 | 쉬운 뜻 |
|---|---|
| **로그 (Log)** | 서버가 요청마다 남기는 일기 한 줄: 시간, IP 주소, 사용자, 페이지, 결과. |
| **노이즈 / 시그널** | 노이즈 = 수천 줄의 평범한 로그. 시그널 = 공격을 보여주는 몇 줄. |
| **크리덴셜 스터핑 (비밀번호 대입)** | 유출된 아이디·비밀번호 목록을 로그인 페이지에 빠르게 계속 넣어 보는 공격. 그중 아직 쓰이는 계정을 노립니다. |
| **API 키** | 프로그램끼리 통신할 때 쓰는 비밀 코드. 도난당하면 남이 대신 쓸 수 있습니다. |
| **권한 상승** | 공격자가 일반 계정을 관리자 계정으로 바꾸는 것. |
| **대량 내보내기** | 데이터를 한꺼번에 많이 내려받는 것. 보통 공격자의 최종 목표입니다. |
| **규칙 엔진 (Stage 1)** | "한 IP에서 60초 안에 로그인 실패 X번 이상" 같은 고정 규칙으로 된 일반 코드. AI 아님. 빠르고, 무료이고, 결과가 항상 같습니다. |
| **공격 체인** | 같은 IP나 사용자로 이어진 의심 사건들을 시간 순으로 묶은 것. 흩어진 경고를 하나의 이야기로 만듭니다. |
| **AI / LLM (Stage 2)** | Gemini 3.1 Flash-Lite(Google). 체인을 읽고 설명하는 저렴한 AI 모델. |
| **토큰** | AI 요금을 매기는 단위(단어 조각 정도). 토큰이 적을수록 싸고 빠릅니다. |
| **MITRE ATT&CK** | 공개된 공격 기법 목록. "T1110.004" 같은 태그가 사용된 기법을 가리킵니다. |
| **차단 (Contain)** | 공격 멈추기: 공격자 IP를 막고 도난당한 키를 폐기합니다. |
| **WAF / Nginx 규칙** | 트래픽을 막는 방화벽 규칙. WAF = 웹 방화벽(여기서는 Cloudflare 형식). Nginx = 흔히 쓰는 웹 서버. |
| **403 BLOCKED** | "접근 금지"를 뜻하는 웹 코드. 차단 후 공격자 요청은 403, 일반 사용자는 계속 200(정상). |
| **Cached / Live** | Cached = 앱에 저장해 둔 AI 답변. Live = 실제 AI 호출. 배포된 앱은 항상 **cached**입니다. live는 각자 자기 컴퓨터에서 자기 키로만 쓰므로, 사이트 방문으로 돈이 나가지 않습니다. |
| **Cloudflare Workers / 배포** | 앱이 돌아가는 호스팅 서비스. 배포 = 새 버전을 인터넷에 올리는 것. |

## 3. 작동 방식
1. **시나리오를 고르고 Simulate Attack을 누릅니다.** 가짜(합성) 로그 3종이 들어 있습니다.
   - **A: 크리덴셜 스터핑:** 1,240줄. 흐름: 비밀번호 대입 → 공격자 IP에서 로그인 성공 → 데이터 대량 내보내기.
   - **B: API 키 남용:** 1,180줄. 흐름: 키 하나를 여러 IP에서 사용 → 권한 상승 → 데이터 대량 내보내기.
   - **정상 트래픽:** 1,050줄, 공격 없음.
2. **Stage 1이 걸러냅니다.** 규칙 5개가 모든 줄을 검사합니다. 화면의 깔때기가 줄어듭니다: **1,240 → 의심 16 → 체인 1개 (98.7% 제거).**
3. **Stage 2가 설명합니다.** 의심 16줄과 체인 요약**만** AI에게 갑니다. 1,240줄 전체는 절대 보내지 않습니다. AI는 무슨 일이 있었는지, MITRE 태그, 위험 점수(A: 92, B: 88)를 돌려줍니다.
4. **스토리보드.** 체인을 시간 순 카드로 보여줍니다. 카드를 누르면 근거가 된 원본 로그가 나옵니다.
5. **비용 배지.** 전부 AI에 보내면 약 71,000 토큰, 체인만 보내면 약 1,330 토큰. **약 54배 적은 토큰, 약 20배 저렴**(추정치, "est." 표시).
6. **차단 (Contain).** 창에 Nginx·WAF 차단 규칙과 키 폐기 명령이 자동으로 나옵니다. 확인하면 상태가 **ACTIVE BREACH**에서 **CONTAINED**로 바뀌고, 공격자의 다음 요청이 **403 BLOCKED**로 표시됩니다.
7. **보고서.** 사고 보고서(Markdown 파일)를 내려받습니다.
8. **정상 트래픽 → Run Stress Test.** 체인 0개, **ALL CLEAR**, AI는 아예 호출하지 않습니다(비용 0).
9. **업로드.** 직접 만든 JSON·CSV 로그 파일(2 MB 이하)도 올릴 수 있습니다.

**중요:** 차단 버튼이 실제 서버를 막지는 않습니다. 시연 화면이며, 규칙은 실제 방화벽에 복사해 쓸 수 있는 텍스트입니다.

## 4. 정말 작동하나요?
배포된 앱에서 확인한 결과:

| 시나리오 | 원본 → 의심 | 제거 | 체인 | AI |
|---|---|---|---|---|
| A 크리덴셜 스터핑 | 1,240 → 16 | 98.7% | 1 | cached, 위험도 92 |
| B API 키 남용 | 1,180 → 14 | 98.8% | 1 | cached, 위험도 88 |
| 정상 | 1,050 → 0 | 100% | 0 | 호출 안 함 |

- 숫자는 설계 문서와 정확히 같고 자동 테스트로 검사합니다. 화면의 숫자는 손으로 적은 것이 하나도 없고 모두 앱이 계산합니다.
- 브라우저에서 전체 흐름 확인: Simulate → ACTIVE BREACH → Contain → CONTAINED → 403 BLOCKED, 정상 → ALL CLEAR.
- **아직 시험 안 함:** 실제 키로 하는 live AI 호출(그래서 시연은 항상 **cached**), 1920×1080 프로젝터 화면 배치.

## 5. 어떻게 만들었나
- **대회 전(허용 범위):** 지침과 가이드만: AI 코딩 도우미용 프로젝트 규칙, 설계 문서, 자동 안전 검사, 클릭해 볼 수 있는 디자인 시안.
- **대회 중:** 앱 코드는 약 60분 동안 **Claude Code**(AI 코딩 도우미)가 작성했습니다. **세션 3개를 동시에** 돌렸고, 각자 프로젝트 사본에서 작업했습니다.
  - **engine:** 가짜 데이터, 규칙 5개, 체인 만들기, API.
  - **ui:** 대시보드 화면.
  - **respond:** AI 단계, 비용 배지, 차단 규칙, 보고서, 403 표시.
  - 네 번째 **조정(coordinator)** 세션이 작업을 합치고, 검사를 돌리고, 배포된 사이트를 시험했습니다.
- **기술:** Next.js + TypeScript + Tailwind CSS, Cloudflare Workers(vinext)에 배포, AI 모델 Gemini 3.1 Flash-Lite(live는 로컬 컴퓨터에서만).

## 6. 발표 자료·영상용
- **시연 순서 (2분):** A → Simulate Attack → 깔때기 보기 → 스토리보드 카드 열기 → 비용 배지 가리키기 → Contain → 403 BLOCKED → 정상으로 바꾸기 → Run Stress Test → ALL CLEAR.
- **핵심 메시지:** "싼 거르기는 규칙이, 설명은 AI가. 노이즈 99% 감소, 토큰 약 54배 절약."
- 녹화 전에 페이지를 새로고침하세요. 숫자는 화면에 나온 그대로 읽으세요.
- 질문을 받으면 "저장된 AI 답변(cached)"이라고 솔직히 말하고, 실제 서버를 막는다고 말하지 마세요.

# Signal in the Noise：团队指南（简体中文）

**在线地址：** https://signal-in-the-noise.simjae325.workers.dev

## 1. 一句话说明
这是一个安全仪表盘：它读取几千行服务器日志，用简单规则丢掉约 99% 无害的日志，只把剩下的**一个攻击故事**交给 AI，由 AI 用通俗的语言解释发生了什么。

**目标用户：** 没有安全团队（SOC）帮忙盯日志的小公司和独立开发者。

## 2. 需要知道的术语

| 术语 | 通俗解释 |
|---|---|
| **日志（Log）** | 服务器为每个请求写下的一行"日记"：时间、IP 地址、用户、页面、结果。 |
| **噪音 / 信号** | 噪音 = 成千上万行正常日志。信号 = 显示攻击的那几行。 |
| **撞库（Credential stuffing）** | 攻击者拿到泄露的用户名和密码列表，在登录页上快速逐个尝试，希望有些账号仍然有效。 |
| **API 密钥（API key）** | 程序之间通信用的秘密代码。被盗后别人就能冒用。 |
| **权限提升** | 攻击者把普通账号变成管理员账号。 |
| **批量导出** | 一次下载大量数据，通常是攻击者的最终目的。 |
| **规则引擎（第一阶段）** | 由固定规则组成的普通代码，例如"同一 IP 在 60 秒内登录失败超过 X 次"。不用 AI，速度快、免费、每次结果相同。 |
| **攻击链** | 由同一 IP 或同一用户串起来、按时间排序的多个可疑事件。它把零散的警报变成一个完整的故事。 |
| **AI / 大语言模型（第二阶段）** | Gemini 3.1 Flash-Lite（Google），负责阅读攻击链并加以解释的低成本 AI 模型。 |
| **Token** | AI 计费的单位（大约是一个词的一部分）。Token 越少，越便宜越快。 |
| **MITRE ATT&CK** | 公开的攻击技术目录。"T1110.004" 这样的标签表示所用的攻击技术。 |
| **遏制（Contain）** | 阻止攻击：封锁攻击者的 IP，作废被盗的密钥。 |
| **WAF / Nginx 规则** | 拦截流量的防火墙规则。WAF = Web 应用防火墙（这里用 Cloudflare 格式）。Nginx = 常见的网页服务器。 |
| **403 BLOCKED** | 表示"禁止访问"的网页状态码。遏制后，攻击者的请求返回 403，普通用户照常返回 200（正常）。 |
| **Cached / Live** | Cached = 预先保存在应用里的 AI 回答。Live = 实时调用 AI。线上应用始终使用 **cached**；live 只在成员自己的电脑上用自己的密钥运行，所以访问网站不会产生费用。 |
| **Cloudflare Workers / 部署** | 应用所在的托管服务。部署 = 把新版本发布到网上。 |

## 3. 工作原理
1. **选择场景，点击 Simulate Attack。** 内置三组虚构（合成）日志：
   - **A：撞库：** 1,240 行。过程：猜密码 → 从攻击者 IP 登录成功 → 批量导出数据。
   - **B：API 密钥滥用：** 1,180 行。过程：同一个密钥被多个 IP 使用 → 权限提升 → 批量导出数据。
   - **正常流量：** 1,050 行，没有攻击。
2. **第一阶段过滤。** 五条规则检查每一行。屏幕上的漏斗逐步缩小：**1,240 → 16 条可疑 → 1 条攻击链（丢弃 98.7%）。**
3. **第二阶段解释。** 只有这 16 条可疑日志和攻击链摘要会发给 AI，绝不会发送全部 1,240 行。AI 返回事件说明、MITRE 标签和风险分数（A：92，B：88）。
4. **故事板。** 攻击链按时间顺序显示为卡片。点击卡片可以看到它背后的原始日志。
5. **成本徽章。** 全部发给 AI 约 71,000 个 token；只发攻击链约 1,330 个 token。也就是 **token 少约 54 倍，费用低约 20 倍**（估算值，标有 "est."）。
6. **遏制（Contain）。** 弹出的面板会自动生成 Nginx、WAF 拦截规则和作废密钥的命令。确认后，状态从 **ACTIVE BREACH** 变为 **CONTAINED**，攻击者之后的请求显示为 **403 BLOCKED**。
7. **报告。** 下载事件报告（Markdown 文件）。
8. **正常流量 → Run Stress Test。** 0 条攻击链，显示 **ALL CLEAR**，完全不调用 AI（成本为 0）。
9. **上传。** 也可以上传自己的 JSON 或 CSV 日志文件（最大 2 MB）。

**注意：** Contain 并不会真正拦截服务器。这是演示画面；生成的规则是可以复制到真实防火墙里的文本。

## 4. 真的能用吗？
在线上应用中检查的结果：

| 场景 | 原始 → 可疑 | 丢弃 | 攻击链 | AI |
|---|---|---|---|---|
| A 撞库 | 1,240 → 16 | 98.7% | 1 | cached，风险 92 |
| B API 密钥滥用 | 1,180 → 14 | 98.8% | 1 | cached，风险 88 |
| 正常 | 1,050 → 0 | 100% | 0 | 未调用 |

- 这些数字与设计文档完全一致，并由自动测试检查。屏幕上没有任何手写的数字，全部由应用计算得出。
- 已在浏览器中检查完整流程：Simulate → ACTIVE BREACH → Contain → CONTAINED → 403 BLOCKED；正常流量 → ALL CLEAR。
- **尚未测试：** 使用真实密钥的 live AI 调用（所以演示时一律用 **cached**），以及 1920×1080 投影仪上的布局。

## 5. 我们是怎么做的
- **比赛前（规则允许）：** 只准备了说明和指南：给 AI 编程助手的项目规则、设计文档、自动安全检查，以及可点击的设计样稿。
- **比赛中：** 所有应用代码都由 **Claude Code**（AI 编程助手）在约 60 分钟内写成，**三个会话同时运行**，各自在项目的独立副本中工作：
  - **engine：** 虚构数据、五条规则、攻击链构建、API。
  - **ui：** 仪表盘界面。
  - **respond：** AI 步骤、成本徽章、拦截规则、报告、403 显示。
  - 第四个**协调（coordinator）**会话负责合并代码、运行检查并测试线上网站。
- **技术：** Next.js + TypeScript + Tailwind CSS，部署在 Cloudflare Workers（通过 vinext），AI 模型为 Gemini 3.1 Flash-Lite（live 仅在本地电脑运行）。

## 6. 制作幻灯片和视频时
- **演示顺序（2 分钟）：** A → Simulate Attack → 看漏斗 → 打开故事板卡片 → 指出成本徽章 → Contain → 403 BLOCKED → 切换到正常流量 → Run Stress Test → ALL CLEAR。
- **核心信息：** "便宜的过滤交给规则，解释交给 AI。噪音减少 99%，token 少约 54 倍。"
- 录制前先刷新页面。数字按屏幕上显示的读，不要另行四舍五入。
- 被问到时，坦白说是"预存的 AI 回答（cached）"，不要说它能拦截真实服务器。

# Signal in the Noise: panduan pasukan (Bahasa Melayu)

**Aplikasi dalam talian:** https://signal-in-the-noise.simjae325.workers.dev

## 1. Dalam satu ayat
Papan pemuka keselamatan yang membaca ribuan baris log pelayan, membuang kira-kira 99% baris yang tidak berbahaya menggunakan peraturan mudah, dan hanya menghantar **satu "cerita serangan"** kepada AI, yang kemudian menerangkannya dalam bahasa mudah.

**Untuk siapa:** syarikat kecil dan pembangun solo yang tiada pasukan keselamatan (SOC) untuk memantau log mereka.

## 2. Istilah yang perlu diketahui

| Istilah | Maksud mudah |
|---|---|
| **Log** | Satu baris "diari" yang ditulis oleh pelayan bagi setiap permintaan: masa, alamat IP, pengguna, halaman, keputusan. |
| **Bising / isyarat (noise / signal)** | Bising = ribuan baris log biasa. Isyarat = beberapa baris yang menunjukkan serangan. |
| **Credential stuffing** | Penyerang mengambil senarai nama pengguna dan kata laluan yang bocor, lalu mencubanya dengan pantas di halaman log masuk, dengan harapan sesetengahnya masih berfungsi. |
| **Kunci API (API key)** | Kod rahsia yang digunakan oleh program untuk berhubung dengan perkhidmatan. Jika dicuri, orang lain boleh menggunakannya. |
| **Peningkatan keistimewaan** | Penyerang menukar akaun biasa menjadi akaun pentadbir (admin). |
| **Eksport pukal** | Memuat turun data dalam jumlah besar sekaligus; selalunya matlamat akhir penyerang. |
| **Enjin peraturan (Peringkat 1)** | Kod biasa dengan peraturan tetap, contohnya "lebih daripada X log masuk gagal dari satu IP dalam 60 saat". Tiada AI. Pantas, percuma, keputusan sentiasa sama. |
| **Rantaian serangan** | Beberapa kejadian mencurigakan yang dihubungkan oleh IP atau pengguna yang sama, mengikut urutan masa. Ia menukar amaran yang berselerak menjadi satu cerita. |
| **AI / LLM (Peringkat 2)** | Gemini 3.1 Flash-Lite (Google), model AI kos rendah yang membaca rantaian dan menerangkannya. |
| **Token** | Unit bayaran AI (lebih kurang sebahagian perkataan). Kurang token = lebih murah dan lebih pantas. |
| **MITRE ATT&CK** | Katalog awam teknik serangan. Tag seperti "T1110.004" menamakan teknik yang digunakan. |
| **Bendung (Contain)** | Hentikan serangan: sekat IP penyerang dan batalkan kunci yang dicuri. |
| **Peraturan WAF / Nginx** | Peraturan tembok api (firewall) untuk menyekat trafik. WAF = tembok api aplikasi web (di sini dalam format Cloudflare). Nginx = pelayan web yang biasa digunakan. |
| **403 BLOCKED** | Kod web untuk "dilarang". Selepas dibendung, permintaan penyerang menerima 403; pengguna biasa masih menerima 200 (OK). |
| **Cached / live** | Cached = jawapan AI yang telah disediakan dan disimpan dalam aplikasi. Live = panggilan AI sebenar. Aplikasi dalam talian sentiasa dalam mod **cached**; live hanya berjalan di komputer ahli sendiri dengan kunci sendiri, jadi melawat laman tidak menelan kos. |
| **Cloudflare Workers / deploy** | Perkhidmatan hosting tempat aplikasi berjalan. Deploy = menerbitkan versi baharu ke internet. |

## 3. Cara ia berfungsi
1. **Pilih senario dan tekan Simulate Attack.** Tiga set log palsu (sintetik) disediakan:
   - **A: Credential stuffing:** 1,240 baris. Cerita: meneka kata laluan → log masuk dari IP penyerang → eksport data pukal.
   - **B: Penyalahgunaan kunci API:** 1,180 baris. Cerita: satu kunci digunakan dari banyak IP → peningkatan keistimewaan → eksport data pukal.
   - **Trafik biasa:** 1,050 baris, tiada serangan.
2. **Peringkat 1 menapis.** Lima peraturan memeriksa setiap baris. Corong (funnel) di skrin mengecil: **1,240 → 16 mencurigakan → 1 rantaian (98.7% dibuang).**
3. **Peringkat 2 menerangkan.** Hanya 16 baris mencurigakan dan ringkasan rantaian dihantar kepada AI, tidak pernah kesemua 1,240 baris. AI memberikan penerangan kejadian, tag MITRE dan skor risiko (A: 92, B: 88).
4. **Papan cerita (storyboard).** Rantaian dipaparkan sebagai kad mengikut urutan masa. Klik kad untuk melihat baris log asal di sebaliknya.
5. **Lencana kos.** Menghantar semua kepada AI ≈ 71,000 token; menghantar rantaian sahaja ≈ 1,330 token. Iaitu **~54× kurang token, ~20× lebih murah** (anggaran, ditanda "est.").
6. **Bendung (Contain).** Panel memaparkan peraturan sekatan Nginx dan WAF serta arahan membatalkan kunci yang siap dijana. Sahkan, dan status bertukar daripada **ACTIVE BREACH** kepada **CONTAINED**; permintaan penyerang seterusnya dipaparkan sebagai **403 BLOCKED**.
7. **Laporan.** Muat turun laporan insiden (fail Markdown).
8. **Trafik biasa → Run Stress Test.** 0 rantaian, **ALL CLEAR**, dan AI langsung tidak dipanggil (kos 0).
9. **Muat naik.** Anda juga boleh memuat naik fail log JSON atau CSV sendiri (sehingga 2 MB).

**Penting:** Butang Contain tidak menyekat pelayan sebenar. Ia skrin demo; peraturan yang dijana ialah teks sebenar yang boleh disalin ke tembok api.

## 4. Adakah ia benar-benar berfungsi?
Disemak pada aplikasi dalam talian:

| Senario | Asal → mencurigakan | Dibuang | Rantaian | AI |
|---|---|---|---|---|
| A Credential stuffing | 1,240 → 16 | 98.7% | 1 | cached, risiko 92 |
| B Penyalahgunaan kunci API | 1,180 → 14 | 98.8% | 1 | cached, risiko 88 |
| Biasa | 1,050 → 0 | 100% | 0 | tidak dipanggil |

- Nombor ini sepadan tepat dengan dokumen reka bentuk dan disemak oleh ujian automatik. Tiada nombor di skrin yang ditaip secara manual; semuanya dikira oleh aplikasi.
- Aliran penuh disemak dalam pelayar: Simulate → ACTIVE BREACH → Contain → CONTAINED → 403 BLOCKED; Biasa → ALL CLEAR.
- **Belum diuji:** panggilan AI live dengan kunci sebenar (jadi sentiasa demo dalam mod **cached**), dan susun atur pada projektor 1920×1080.

## 5. Bagaimana kami membinanya
- **Sebelum acara (dibenarkan):** hanya arahan dan panduan: peraturan projek untuk pembantu pengekodan AI, dokumen reka bentuk, semakan keselamatan automatik, dan contoh reka bentuk yang boleh diklik.
- **Semasa acara:** semua kod aplikasi ditulis dalam kira-kira 60 minit oleh **Claude Code** (pembantu pengekodan AI), dengan **tiga sesi berjalan serentak**, setiap satu dalam salinan projek sendiri:
  - **engine:** data palsu, 5 peraturan, pembina rantaian, API.
  - **ui:** skrin papan pemuka.
  - **respond:** langkah AI, lencana kos, peraturan sekatan, laporan, paparan 403.
  - Sesi keempat, **penyelaras (coordinator)**, menggabungkan kerja, menjalankan semakan dan menguji laman dalam talian.
- **Teknologi:** Next.js + TypeScript + Tailwind CSS, dihoskan di Cloudflare Workers (melalui vinext), model AI Gemini 3.1 Flash-Lite (live hanya di komputer tempatan).

## 6. Untuk slaid dan video
- **Urutan demo (2 minit):** A → Simulate Attack → lihat corong → buka kad papan cerita → tunjuk lencana kos → Contain → 403 BLOCKED → tukar ke Biasa → Run Stress Test → ALL CLEAR.
- **Mesej utama:** "Peraturan buat penapisan yang murah, AI buat penerangan. 99% kurang bising, ~54× kurang token."
- Muat semula halaman sebelum merakam. Baca nombor seperti yang dipaparkan di skrin; jangan bundarkan secara berbeza.
- Jika ditanya, katakan dengan jujur "jawapan AI yang disimpan (cached)"; jangan dakwa ia menyekat pelayan sebenar.
