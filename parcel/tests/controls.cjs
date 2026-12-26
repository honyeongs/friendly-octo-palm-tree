// Exercise the distributable HTML through its public controls, in disposable offline profiles.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs/promises');
module.exports = async function testControls(browser, record) {
  const url = pathToFileURL('index.html').href;
  for (const touch of [false, true]) {
    const context = await browser.newContext({
      offline: true,
      acceptDownloads: true,
      hasTouch: touch,
      viewport: touch ? { width: 390, height: 844 } : { width: 1220, height: 760 },
    });
    try {
      const page = await context.newPage(),
        errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('request', (r) => {
        if (/^https?:/.test(r.url())) errors.push(r.url());
      });
      const click = async (q) =>
        touch ? page.locator(q).first().tap() : page.locator(q).first().click();
      const visible = async (q) => await page.locator(q).first().waitFor({ state: 'visible' });
      const read = async () =>
        page.evaluate(() => JSON.parse(localStorage.getItem('littleParcelSave')));
      await page.goto(url);
      await visible('#start');
      await page.selectOption('#quality', 'low');
      await click('#start');
      await click('#letterNext');
      if (touch) await click('#phoneToggle');
      await click('.order button');
      await visible('#nav');
      assert.match(await page.innerText('#nav'), /빵집/);
      if (touch) {
        assert.equal(await page.getAttribute('#phoneToggle', 'aria-expanded'), 'false');
        await visible('#touchDrive');
        const controls = ['#touchDrive', '#quickActions', '#nav', '.phone', '.topbar'];
        const rectangles = await Promise.all(controls.map((q) => page.locator(q).boundingBox()));
        for (const [i, a] of rectangles.entries()) {
          assert.ok(
            a && a.x >= -1 && a.y >= -1 && a.x + a.width <= 391 && a.y + a.height <= 845,
            controls[i] + ' outside viewport',
          );
          for (let j = 0; j < i; j++) {
            const b = rectangles[j];
            assert.ok(
              a.x + a.width <= b.x ||
                b.x + b.width <= a.x ||
                a.y + a.height <= b.y ||
                b.y + b.height <= a.y,
              controls[i] + ' overlaps ' + controls[j],
            );
          }
        }
        const gas = await page.locator('[data-drive=KeyW]').boundingBox();
        const finger = await context.newCDPSession(page);
        await finger.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: gas.x + 10, y: gas.y + 10 }],
        });
        await page.waitForFunction(
          () => parseInt(document.querySelector('#speedValue').textContent) > 2,
        );
        await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.keyboard.down('w');
        await page.waitForFunction(
          () => parseInt(document.querySelector('#speedValue').textContent) > 5,
        );
        await page.keyboard.up('w');
        await page.keyboard.down('Space');
        await page.waitForFunction(
          () => document.querySelector('#speedValue').textContent === '0 km/h',
        );
        await page.keyboard.up('Space');
      }
      await click('#cameraBtn');
      await click('#mapBtn');
      await click('#mapCanvas');
      await visible('.mapGrid.zoomed');
      await click('.mapClose');
      await click('#pauseBtn');
      await visible('#journal');
      await click('#saveBtn');
      const state = await read();
      assert.ok(state.iso && state.fuel < 60 && state.orders.some((o) => o.state === 'accepted'));
      assert.ok(Math.hypot(state.position[0] + 32, state.position[1] - 34) > 0.04);
      record(
        touch
          ? '세로 화면 버튼 배치·터치 가속·지도 확대·저장'
          : '키보드 가속·정지·카메라 전환·지도 확대·저장',
      );
      if (!touch) {
        const file = page.waitForEvent('download');
        await click('#exportBtn');
        const data = await fs.readFile(await (await file).path());
        const backup = JSON.parse(data.toString());
        assert.deepEqual(backup.position, state.position);
        page.once('dialog', (d) => d.accept());
        await page.locator('#saveFile').setInputFiles({
          name: 'Little-Parcel-save.json',
          mimeType: 'application/json',
          buffer: data,
        });
        await page.waitForFunction(() =>
          document.querySelector('#notice').textContent.includes('불러왔어요'),
        );
        await page.reload();
        await visible('#start');
        assert.match(await page.innerText('#start'), /이어서/);
        await click('#start');
        await visible('#nav');
        const restored = await read();
        assert.equal(restored.selectedId, backup.selectedId);
        assert.equal(restored.fuel, backup.fuel);
        await click('#pauseBtn');
        await click('#contrast');
        await click('#calm');
        await click('#largePrint');
        await click('[data-uniform="1"]');
        await click('#doorMode');
        await click('#titleBtn');
        const prior = await read();
        assert.ok(
          prior.contrast && prior.calm && prior.largePrint && prior.uniform === 1 && prior.doorMode,
        );
        await click('#practice');
        await visible('#lesson');
        await page.keyboard.down('w');
        await page.waitForFunction(() =>
          document.querySelector('#lessonCue').textContent.includes('Space'),
        );
        await page.keyboard.up('w');
        await page.keyboard.down('Space');
        await page.waitForFunction(() =>
          document.querySelector('#lessonCue').textContent.includes('빵집'),
        );
        await page.keyboard.up('Space');
        await click('#endLessons');
        await visible('#start');
        const after = await read();
        assert.equal(after.fuel, prior.fuel);
        assert.deepEqual(after.position, prior.position);
        assert.equal(after.selectedId, prior.selectedId);
        assert.ok(
          after.doorMode && after.calm && after.contrast && after.largePrint && after.uniform === 1,
        );
        record('연습 모드 가속·제동·종료 후 본편 연료·위치·주문과 접근성 설정 유지');
        await page.addInitScript(() => {
          const state = JSON.parse(localStorage.getItem('littleParcelSave'));
          Object.assign(state, {
            position: [2, 38],
            mainDone: 0,
            regularDone: 0,
            coins: 0,
            orders: [
              {
                id: 1,
                main: true,
                mainIndex: 0,
                state: 'cargo',
                age: 0,
                tip: 38,
                from: 'bakery',
                to: 'home1',
              },
            ],
            selectedId: 1,
          });
          localStorage.setItem('littleParcelSave', JSON.stringify(state));
        });
        await page.reload();
        await click('#start');
        await visible('#walkButton');
        await page.keyboard.press('f');
        await page.keyboard.down('w');
        await page.waitForFunction(() =>
          document.querySelector('#prompt').textContent.includes('물품 전달하기'),
        );
        await page.keyboard.up('w');
        await page.keyboard.press('e');
        await page.waitForFunction(
          () => JSON.parse(localStorage.getItem('littleParcelSave')).mainDone === 1,
        );
        const delivered = await read();
        assert.equal(delivered.coins, 61);
        assert.equal(delivered.deliveryLog.length, 1);
        record('키보드 하차·직접 전달과 보너스 자동 저장');
        record('저장 파일 내보내기·불러오기와 새로고침 후 이어서 배달');
      } else {
        await page.setViewportSize({ width: 844, height: 390 });
        await click('#resume');
        await visible('#touchDrive');
        await click('#cameraBtn');
        assert.equal((await read()).iso, false);
        record('가로 회전 후 메뉴 복귀와 터치 시점 변경');
      }
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
};
