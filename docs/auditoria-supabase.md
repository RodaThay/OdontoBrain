# Auditoria de segurança do Supabase

Auditoria local de 13/12/2026. Escopo do código em `src/`, bundle do navegador, schema declarado pelas migrations, RPCs que acessam esses dados e políticas de Storage. Os testes de banco usaram PostgreSQL local com contas, clínicas e objetos sintéticos. O projeto Supabase remoto e suas configurações de Auth, Data API e Storage ficaram fora da verificação.

## Achados e correções

| Prioridade | Achado | Correção ou estado |
| --- | --- | --- |
| Alta | A leitura de panorâmicas seguia a permissão do estúdio, mas deixava de aplicar a visibilidade do orçamento acadêmico ou comercial. Upload e exclusão ainda usavam regras antigas por cargo. | A migration alinha leitura com o orçamento, restringe upload e limpeza a profissionais habilitados e protege objetos vinculados contra exclusão. |
| Média | As políticas de documentos validavam o primeiro trecho do nome, inclusive nomes na raiz do bucket. Referências a documentos em JSON eram gravadas sem validar o prefixo. | A migration exige pasta real da clínica, valida o caminho persistido, reforça o caráter privado dos buckets e bloqueia escritas diretas de atualização ou movimentação dos arquivos. |
| Média | O build permitia que uma chave privada fosse configurada acidentalmente com nome de variável pública. | A configuração aceita apenas a URL e a chave publicável ou `anon` do Supabase no namespace público. O worker privilegiado foi marcado como exclusivo do servidor. |
| Média | O carregamento da panorâmica aceitava um endereço de imagem gravado nos dados de desenho. | O frontend carrega imagens clínicas apenas pela referência do bucket autenticado, com URL assinada. |
| Pendente para produção | O cadastro do protótipo permite ao titular escolher o plano da nova clínica. O plano inicial ainda depende da escolha no cadastro. | A escolha pertence somente à clínica criada pelo cadastro. Confirme a fonte de aprovação dos planos antes de usar o cadastro público como controle de entitlement. |

## Inventário e fronteiras

| Dados | Armazenamento | Controle |
| --- | --- | --- |
| Clínica e equipe | `public.clinics`, `public.profiles` | RLS usa perfil ativo ligado a `auth.uid()`. Alterações de equipe passam por RPC do titular. |
| Pacientes, agenda, orçamentos e movimentos financeiros | `public.patients`, `public.appointments`, `public.budgets`, `public.transactions` | RLS aplica clínica, módulo, perfil e plano. Escritas passam pela RPC que deriva a clínica da sessão. Referências entre registros usam chaves estrangeiras compostas com `clinic_id`. |
| Estoque, laboratório, documentos e comunicação interna | `public.clinic_workspace` | RLS por clínica e área. Conversas e avisos passam por RPC que filtra os registros pelo participante. |
| Convites | `odontobrain_private.clinic_invites` | Tabela privada com RLS e escrita por RPC ou gatilho de provisionamento. |
| Preferências e fila de WhatsApp | `public.whatsapp_automations`, `public.whatsapp_queue` | RLS por clínica e plano. O telefone e o corpo da mensagem da fila ficam fora das colunas acessíveis pelo cliente. Retirar um item e registrar seu resultado são operações do worker de servidor. |
| Panorâmicas e arquivos da clínica | `panoramic-exams`, `clinic-documents` | Buckets privados com políticas restritivas por clínica, permissão e operação. O frontend usa `createSignedUrl` por 3.600 segundos para panorâmicas e 60 segundos para documentos. |

As nove tabelas públicas declaradas pelas migrations têm RLS. As políticas de negócio não concedem acesso geral a `anon` ou `authenticated`. Estoque, laboratório, documentos e mensagens internas usam áreas do workspace e os convites usam o schema privado, sem tabelas públicas independentes para esses módulos.

## Evidência local

- Busca em `src/`, regras do Git e build com valores sintéticos de credenciais. O bundle não incluiu as referências nem os valores de teste dos segredos de servidor. O build rejeitou uma variável pública extra e uma chave privada no lugar da chave anônima.
- Migrations executadas em PostgreSQL local. Foram verificados o catálogo de RLS, leituras entre clínicas, escritas diretas sem privilégio, vínculos clínicos entre registros, edição de membros, permissões por plano, objetos vinculados e isolamento dos dois buckets. Uma política permissiva de teste foi adicionada apenas ao banco descartável para verificar que as restrições dos dois buckets continuam se aplicando.
- Nenhum uso de `getPublicUrl` foi encontrado para arquivos privados no código da aplicação. URLs assinadas já emitidas permanecem utilizáveis pelo portador até expirarem. [Supabase — URLs assinadas](https://supabase.com/docs/guides/storage/serving/downloads)

As conclusões valem para esta revisão do repositório e para o schema recriado localmente. A migration de endurecimento precisa ser aplicada e os grants, políticas e buckets efetivos precisam ser conferidos no projeto remoto antes de declarar a produção validada.
