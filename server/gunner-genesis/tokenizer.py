"""Original byte-level tokenizer, lossless UTF-8; no learned vocabulary yet."""
class ByteTokenizer:
    vocab_size=259
    pad_id=256
    bos_id=257
    eos_id=258
    def encode(self,text):
        return [self.bos_id,*text.encode("utf-8"),self.eos_id]
    def decode(self,ids):
        if any(not isinstance(i,int) or not 0<=i<259 for i in ids):
            raise ValueError("Invalid token")
        return bytes(i for i in ids if i<256).decode("utf-8")
if __name__=="__main__":
    t=ByteTokenizer()
    for s in ("","BLACKCELL","Gunner — intelligence","世界"):
        assert t.decode(t.encode(s))==s
    print("Byte tokenizer round-trip PASS")
