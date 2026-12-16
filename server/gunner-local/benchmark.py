"""Real, synthetic-only pilot acceptance test; no production memory touched."""
import tempfile,time
from pathlib import Path
from runtime import post,OLLAMA,MODEL,CONTEXT,mem_config,memory_guard,extract_and_remember,briefing,KEYS
from mem0 import Memory

def main():
    memory_guard()
    with tempfile.TemporaryDirectory(prefix="gunner-test-",dir="/data") as tmp:
        config=mem_config()
        config["vector_store"]["config"]["path"]=str(Path(tmp)/"vectors")
        config["history_db_path"]=str(Path(tmp)/"history.db")
        m=Memory.from_config(config)
        # First verify local embedding and owner isolation, then real extraction.
        m.add([{"role":"user","content":"For synthetic tests only, I prefer cobalt blue report covers."}],user_id="synthetic-a",infer=False)
        result=m.search("preferred report cover",filters={"user_id":"synthetic-a"},top_k=3)
        assert any("cobalt" in x.get("memory","").lower() and x.get("user_id")=="synthetic-a" for x in result["results"]),"Local retrieval failed"
        assert not m.search("preferred report cover",filters={"user_id":"synthetic-b"},top_k=3)["results"],"Memory scope failure"
        memory_guard()
        begun=time.monotonic()
        reply=post(OLLAMA+"/api/chat",{"model":MODEL,"messages":[{"role":"system","content":"You are Gunner. Give a concise, evidence-based recommendation."},{"role":"user","content":"Synthetic test: 2 of 5 comparisons completed. What is the remaining quota?"}],"stream":False,"options":{"num_ctx":CONTEXT,"num_thread":3,"num_predict":96,"temperature":0},"keep_alive":0},timeout=300)
        answer=reply.get("message",{}).get("content","")
        assert answer.strip(),"No local model response"
        assert "3" in answer or "three" in answer.lower(),"Synthetic quota reasoning failed"
        print("Local model response and quota arithmetic: PASS",flush=True)
        print("Inference wall seconds:",round(time.monotonic()-begun,1),flush=True)
        print("Generated tokens:",reply.get("eval_count"),flush=True)
        memory_guard()
        evidence={"days":[{"day_utc":"2026-12-16","completed_target":dict(zip(KEYS,[[0,5],[0,3],[0,1],[0,1]]))}],"learned_classes":1}
        result=briefing(evidence,"Assess VOSTEK today and recommend the next priority.",[])
        assert "Crop comparisons: 0 completed, 5 target, 5 remaining." in result
        assert "Learned uniform classes, total: 1." in result
        assert "Owner approval required" in result
        print("Structured executive decision and zero-completion regression: PASS",flush=True)
        memory_guard()
        count=extract_and_remember(m,"synthetic-b","For synthetic tests only, I prefer concise bullet point daily briefings.")
        assert count>0,"No durable preference extracted"
        result=m.search("daily briefing format preference",filters={"user_id":"synthetic-b"},top_k=3)
        assert any(x.get("user_id")=="synthetic-b" and ("bullet" in x.get("memory","").lower() or "concise" in x.get("memory","").lower()) for x in result["results"]),"Automatic memory extraction not verified"
        print("Local embedding, memory extraction and owner isolation: PASS",flush=True)
        memory_guard()
if __name__=="__main__":main()
