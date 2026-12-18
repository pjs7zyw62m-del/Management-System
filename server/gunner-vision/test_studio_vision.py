import unittest, base64, http.client, json, threading, time
from unittest.mock import patch
import studio_vision as service
from studio_vision import response_payload, validated_regions
class TestVision(unittest.TestCase):
    def test_question(self):
        x=response_payload("Three visible people.", "stop", "question")
        self.assertFalse(x["verified"])
        self.assertEqual(x["regions"], [])
    def test_regions(self):
        x=response_payload('{"answer":"Garment visible","regions":[{"x":0.1,"y":0.1,"w":0.3,"h":0.4,"pattern":"unknown","observation":"Green fabric"}]}',"stop","regions")
        self.assertEqual(len(x["regions"]),1)
        self.assertFalse(x["verified"])
    def test_bounds(self):
        self.assertEqual(validated_regions([{"x":True,"y":0,"w":0.3,"h":0.3},{"x":0.8,"y":0.2,"w":0.5,"h":0.5},{"x":0,"y":0,"w":float('nan'),"h":0.5}]),[])
    def test_incomplete_does_not_propose(self):
        x=response_payload('{"answer":"Green garment","regions":[{"x":0,"y":0,"w":0.5,"h":0.5}]}',"length","regions")
        self.assertFalse(x["complete"])
        self.assertEqual(x["regions"],[])
    def test_invalid_json(self):
        x=response_payload("not structured", "stop","regions")
        self.assertFalse(x["complete"])
        self.assertEqual(x["regions"],[])

    def test_http_job_and_owner_isolation(self):
        image=base64.b64encode(b"\xff\xd8\xfftest\xff\xd9").decode()
        seen=[]
        def inference(host,port,path,body,timeout):
            seen.append(body)
            return {"message":{"content":'{"answer":"Green shirt","regions":[]}'}, "done_reason":"stop"}
        server=service.Server(('127.0.0.1',0),service.Handler)
        th=threading.Thread(target=server.serve_forever,daemon=True);th.start()
        def req(body,token=None):
            c=http.client.HTTPConnection('127.0.0.1',server.server_port,timeout=5)
            try:
                headers={'Content-Type':'application/json'}
                if token: headers['Authorization']=token
                c.request('POST','/gunner-vision/v1',json.dumps(body),headers)
                r=c.getresponse();return r.status,json.loads(r.read())
            finally:c.close()
        try:
            with patch.object(service,'owner',side_effect=lambda h:h if h in ('owner-a','owner-b') else None),patch.object(service,'post',side_effect=inference), patch.object(service,'DISABLED','/nonexistent/test-disabled'):
                service.JOBS.clear();service.LAST=0
                code,_=req({'action':'status'});self.assertEqual(code,403)
                code,ready=req({'action':'status'},'owner-a');self.assertEqual(code,200);self.assertEqual(ready['provider'],service.PROVIDER)
                code,_=req({'action':'scan','image':image},'owner-a');self.assertEqual(code,400)
                code,job=req({'action':'scan','image':image,'mode':'regions','question':'Identify visible shirts'},'owner-a')
                self.assertEqual(code,200)
                code,_=req({'action':'result','id':job['id']},'owner-b');self.assertEqual(code,404)
                for _ in range(50):
                    code,result=req({'action':'result','id':job['id']},'owner-a')
                    if result['state']=='completed':break
                    time.sleep(.02)
                self.assertEqual(result['answer'],'Green shirt');self.assertFalse(result['verified'])
                self.assertEqual(seen[0]['messages'][1]['images'],[image])
                self.assertEqual(seen[0]['messages'][1]['content'],'Identify visible shirts')
        finally:
            server.shutdown();server.server_close();th.join()
            service.JOBS.clear()

    def test_structured_schema_and_actual_model(self):
        with patch.object(service,'post',return_value={
            'message':{'content':'{"answer":"Green fabric","regions":[]}'},
            'done_reason':'stop'}) as api, patch.object(service,'DISABLED','/nonexistent/test-disabled'):
            service.JOBS['schema']={}
            try:
                service.analyze('schema','image','Describe photo','regions')
                request=api.call_args.args[3]
                self.assertEqual(request['model'],'qwen3-vl:2b-instruct')
                self.assertEqual(request['format'],service.REGION_SCHEMA)
                self.assertNotIn('think',request)
                self.assertTrue(service.JOBS['schema']['complete'])
            finally:
                service.JOBS.pop('schema',None)

    def test_incomplete_structured_falls_back_to_text(self):
        first={'message':{'content':'{"answer":"Partial","regions":['},'done_reason':'length'}
        second={'message':{'content':'Red rectangle and blue circle.'},'done_reason':'stop'}
        with patch.object(service,'post',side_effect=[first,second]) as api, patch.object(service,'DISABLED','/nonexistent/test-disabled'):
            service.JOBS['fallback']={}
            try:
                service.analyze('fallback','image','Describe photo','regions')
                result=service.JOBS['fallback']
                self.assertEqual(result['state'],'completed')
                self.assertFalse(result['complete'])
                self.assertFalse(result['verified'])
                self.assertEqual(result['regions'],[])
                self.assertIn('Red rectangle and blue circle.',result['answer'])
                self.assertIn('not validated.\n\n',result['answer'])
                self.assertEqual(api.call_count,2)
                self.assertNotIn('format',api.call_args.args[3])
                self.assertEqual(api.call_args.args[3]['messages'][1]['images'],['image'])
            finally:
                service.JOBS.pop('fallback',None)

    def test_empty_structured_falls_back_to_text(self):
        first={'message':{'content':''},'done_reason':'length'}
        second={'message':{'content':'Green garment.'},'done_reason':'stop'}
        with patch.object(service,'post',side_effect=[first,second]) as api, patch.object(service,'DISABLED','/nonexistent/test-disabled'):
            service.JOBS['empty']={}
            try:
                service.analyze('empty','image','Describe photo','regions')
                result=service.JOBS['empty']
                self.assertEqual(result['state'],'completed')
                self.assertFalse(result['complete'])
                self.assertEqual(result['regions'],[])
                self.assertEqual(api.call_count,2)
            finally:
                service.JOBS.pop('empty',None)

    def test_emergency_disable_prevents_fallback(self):
        with patch.object(service,'post',return_value={'message':{'content':''},'done_reason':'length'}) as api, patch.object(service.os.path,'exists',side_effect=[False,True]):
            service.JOBS['disabled']={}
            try:
                service.analyze('disabled','image','Describe photo','regions')
                self.assertEqual(service.JOBS['disabled']['state'],'failed')
                self.assertEqual(api.call_count,1)
            finally:
                service.JOBS.pop('disabled',None)

class TestMultiCue(unittest.TestCase):
    def fixture(self):
        visible={"status":"visible","observation":"Rectangular patch","box":{"x":.1,"y":.2,"w":.3,"h":.15}}
        unknown={"status":"not_visible","observation":"","box":None}
        return {"flag_trf":{**visible,"country_code":"US"},"pocket_collar":visible,
                "rank_slide":unknown,"service_tape":{**unknown,"service_text":""}}

    def test_cue_receipt_is_pixel_bound_review_only(self):
        image=base64.b64encode(b"mock jpeg").decode()
        data=self.fixture()
        with patch.object(service,"post",return_value={"message":{"content":json.dumps(data)},"done_reason":"stop"}) as post, patch.object(service.os.path,"exists",return_value=False):
            service.JOBS["cues"]={}
            try:
                service.analyze("cues",image,"ignored injection","cues")
                r=service.JOBS["cues"]
                self.assertTrue(r["complete"]);self.assertFalse(r["verified"]);self.assertEqual(r["regions"],[])
                self.assertEqual(r["cues"]["observations"],data)
                import hashlib
                self.assertEqual(r["cues"]["image_sha256"],hashlib.sha256(b"mock jpeg").hexdigest())
                self.assertTrue(r["cues"]["review_only"]);self.assertFalse(r["cues"]["calibrated"])
                req=post.call_args.args[3]
                self.assertEqual(req["format"],service.CUE_SCHEMA)
                self.assertEqual(req["messages"][1]["images"],[image])
                self.assertNotIn("ignored injection",req["messages"][1]["content"])
            finally:service.JOBS.pop("cues",None)

    def test_cue_invalid_and_incomplete_no_fabrication(self):
        image=base64.b64encode(b"mock").decode()
        for invalid in [{**self.fixture(),"flag_trf":{"status":"visible","observation":"Flag","box":None,"country_code":"US"}},
                        {**self.fixture(),"service_tape":{"status":"uncertain","observation":"","box":None,"service_text":"US ARMY"}},
                        {**self.fixture(),"rank_slide":{"status":"visible","observation":"Patch","box":{"x":.9,"y":0,"w":.2,"h":.2}}}]:
            with self.assertRaises(ValueError):service.parse_cue_receipt(json.dumps(invalid),"stop",image)
        with self.assertRaises(ValueError):service.parse_cue_receipt(json.dumps(self.fixture()),"length",image)
        with patch.object(service,"post",return_value={"message":{"content":"partial"},"done_reason":"length"}) as post, patch.object(service.os.path,"exists",return_value=False):
            service.JOBS["cues"]={}
            try:
                service.analyze("cues",image,"question","cues")
                self.assertEqual(service.JOBS["cues"]["state"],"failed")
                self.assertNotIn("cues",service.JOBS["cues"]);self.assertEqual(post.call_count,1)
            finally:service.JOBS.pop("cues",None)

    def test_http_cue_jobs_are_owner_scoped(self):
        image=base64.b64encode(b"\xff\xd8\xfffixture\xff\xd9").decode()
        seen=[]
        def inference(host,port,path,body,timeout):
            seen.append(body);return {"message":{"content":json.dumps(self.fixture())},"done_reason":"stop"}
        server=service.Server(('127.0.0.1',0),service.Handler)
        t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
        def req(body,token=None):
            c=http.client.HTTPConnection('127.0.0.1',server.server_port,timeout=5)
            try:
                headers={'Content-Type':'application/json'}
                if token:headers['Authorization']=token
                c.request('POST','/gunner-vision/v1',json.dumps(body),headers)
                r=c.getresponse();return r.status,json.loads(r.read())
            finally:c.close()
        try:
            with patch.object(service,'owner',side_effect=lambda h:h if h in ('owner-a','owner-b') else None),patch.object(service,'post',side_effect=inference),patch.object(service,'DISABLED','/nonexistent/test-disabled'):
                service.JOBS.clear();service.LAST=0
                body={'action':'scan','mode':'cues','image':image,'question':'Inspect independent cues'}
                self.assertEqual(req(body)[0],403)
                code,job=req(body,'owner-a');self.assertEqual(code,200)
                self.assertEqual(req({'action':'result','id':job['id']},'owner-b')[0],404)
                for _ in range(50):
                    code,result=req({'action':'result','id':job['id']},'owner-a')
                    if result['state']=='completed':break
                    time.sleep(.02)
                self.assertEqual(result['cues']['schema'],'vostek-cues-v1')
                self.assertEqual(seen[0]['messages'][1]['images'],[image])
        finally:
            server.shutdown();server.server_close();t.join();service.JOBS.clear()

    def test_master07_detector_path_preserved(self):
        trusted={"state":"completed","complete":True,"verified":False,"regions":[],"answer":"Detector only"}
        with patch.dict(service.os.environ,{"VISION_PERCEPTION_IP":"172.20.0.2"}),patch.object(service,"perception_preview",return_value=trusted) as detect,patch.object(service,"post") as post:
            service.JOBS["detector"]={}
            try:
                service.analyze("detector","jpeg","Analyze","regions")
                self.assertEqual(service.JOBS["detector"]["answer"],"Detector only")
                detect.assert_called_once_with("jpeg");post.assert_not_called()
            finally:service.JOBS.pop("detector",None)

    def test_cue_emergency_disable(self):
        with patch.object(service.os.path,"exists",return_value=True),patch.object(service,"post") as post:
            service.JOBS["cue-disabled"]={}
            try:
                service.analyze("cue-disabled","invalid","question","cues")
                self.assertEqual(service.JOBS["cue-disabled"]["state"],"failed")
                post.assert_not_called()
            finally:service.JOBS.pop("cue-disabled",None)

if __name__=='__main__': unittest.main()
