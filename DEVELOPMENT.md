# 개발과 배포

- 편집 순서는 src/index.html에 나열된 {{desk:경로}}로 결정합니다. src/html은 화면, src/css는 스타일, src/js는 기능, src/vendor는 기존 내장 라이브러리입니다. 없는 폴더는 사용하지 않습니다.
- 경계 양쪽의 줄바꿈까지 보존합니다. 각 조각은 같은 스크립트와 전역 범위를 공유하므로 개별 실행하지 마세요. 새 파일은 src/index.html에 한 번 포함합니다.
- Node.js 22 이상에서 node build.cjs로 orderdesk.html을 만들고 node build.cjs --check로 결과를 확인합니다. npm 설치가 필요 없습니다.
- main에 src, build.cjs 또는 워크플로 변경을 올리면 GitHub Actions가 빌드하고 차이가 있는 경우에만 orderdesk.html을 커밋합니다. 실패 시 Actions에서 로그 확인 후 수정하고 다시 실행합니다. 직접 배포할 때는 빌드 결과와 소스를 같은 커밋에 넣습니다.
- 루트 orderdesk.html은 생성물입니다. 직접 편집하지 마세요. 런처가 이 경로와 Git blob SHA로 업데이트를 판별합니다. 앱 ID, 데이터 키, 저장소 버전, 메시지 형식을 변경할 때는 이전 데이터로 저장과 재실행을 확인하세요.

공통 조각은 src/shared/lock.json으로 고정합니다. {{shared:파일명}}은 [Launcher/shared](https://github.com/gemiyeol-web/Launcher/tree/main/shared)에서 수정하고 [동기화 및 검증 지침](https://github.com/gemiyeol-web/Launcher/blob/main/SHARED.md)을 따릅니다.
