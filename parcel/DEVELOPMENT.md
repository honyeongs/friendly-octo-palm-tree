# Little Parcel 2.0

Node.js 22.12 이상과 Chrome에서 저장소 루트를 기준으로 실행합니다.

```sh
npm ci --prefix parcel
npm test --prefix parcel
```

`node parcel/build.mjs`로 오프라인 실행 파일 `index.html`을 생성합니다.
배포 파일을 직접 수정하지 마세요. 다른 프로젝트의 루트 빌드나 .parcel-build 캐시는 사용하지 않습니다.

- game.html은 화면 틀과 스타일, src/data.js는 장소와 이야기 원본입니다.
- src/core.js는 한 프레임의 처리 순서와 공유 상태를 관리합니다.
- src의 나머지 파일은 독립 스크립트로 실행하지 않습니다. 빌드가 같은 비공개 모듈 범위에 결합합니다.
- tests/release.js의 연속 주행은 실제 가속·제동·교통·날짜·연료·신선도 처리를 호출합니다. 시험을 위해 일일 주문을 갱신해 특정 동네의 주문을 선택합니다.
- check.cjs는 임시 브라우저 프로필로 file URL을 열어 실제 플레이 저장과 분리합니다. `node parcel/check.cjs --report`로 결과를 갱신합니다.
- `index.html?check=play`는 수동 확인용 별도 저장입니다. 일반 플레이는 주소 뒤의 매개변수를 생략하세요.

