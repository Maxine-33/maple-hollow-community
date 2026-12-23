"""Sample the rendered roads while zooming out, then return to driving."""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

GAME = Path(__file__).resolve().parents[1] / 'index.html'


def check(page, game):
    page.add_init_script('window.requestAnimationFrame=()=>1')
    page.add_init_script(path=Path(__file__).with_name('clock.js'))
    page.goto(game.resolve().as_uri())
    result = page.evaluate("""()=>{
        save.story={v:1,done:0,active:null,x:20,z:30,heading:Math.PI};
        $('startBtn').click(); __step(3400,50);
        if(flight || earthMode || phase!=='roam')throw Error('Expected driving camera');
        const driverNear=camera.near;
        Object.assign(robotState,{x:-30,z:0,speed:0});
        camTarget.set(-30,.85,0);
        Object.assign(cam,{yaw:Math.PI/2,tYaw:Math.PI/2,pitch:1.30,tPitch:1.30});
        // Isolate the road/terrain depth test from moving clouds and fog.
        CloudSky.layer.visible=false;
        scene.fog=null;
        const gl=renderer.getContext(), w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
        const rgb=new Uint8Array(4*w*h), p=new THREE.Vector3();
        function green(x,z){
            p.set(x,.04,z).project(camera);
            const i=4*(Math.floor((1+p.y)*h/2)*w+Math.floor((1+p.x)*w/2));
            return rgb[i+1]>rgb[i]+12 && rgb[i+1]>rgb[i+2]+12;
        }
        const shots=[];
        for(const dist of [480,480.7,486,496,500]){
            cam.dist=cam.tDist=dist;
            tickCamera(1/60);
            renderer.render(scene,camera);
            gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgb);
            let road=0,drive=0,grass=0;
            for(let x=-197;x<=142;x++){
                for(let z=-3;z<=3;z++)road+=green(x,z);
                grass+=green(x,10); // Positive control catches blank frames.
            }
            for(let z=-72;z<-15;z++){
                const x=z<-38 ? z-38 : -70+(z+12)*6/26;
                for(let dx=-2;dx<=2;dx++)drive+=green(x+dx,z);
            }
            shots.push({dist,road:road/(340*7),drive:drive/(57*5),grass:grass/340});
        }
        cam.tDist=11.2;cam.tPitch=.27;
        for(let i=0;i<180;i++)tickCamera(1/60);
        return {shots,driverNear,returned:camera.near,error:gl.getError()};
    }""")
    assert result['error'] == 0 and result['driverNear'] == result['returned'], result
    for shot in result['shots']:
        # Allow for trees overhanging the road, but no bands of grass.
        assert shot['grass'] > .55 and shot['road'] < .04 and shot['drive'] < .02, result
    print('Overview roads stable and driving camera restored', result['shots'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--build', type=Path, default=GAME)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        check(browser.new_page(viewport=dict(width=1080, height=660)), args.build)
        browser.close()
