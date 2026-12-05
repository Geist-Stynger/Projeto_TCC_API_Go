import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { FloppyDisk, UserCircle } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { usuariosApi } from '@/api/usuarios.api';
import { getApiErrorMessage } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const perfilSchema = z.object({
  apelido: z.string().trim().min(2, 'O apelido deve ter pelo menos 2 caracteres'),
  email: z.string().trim().email('Informe um e-mail válido'),
});

type PerfilFormValues = z.infer<typeof perfilSchema>;

export function PerfilPage() {
  const { user, updateLocalUser } = useAuth();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PerfilFormValues>({
    resolver: zodResolver(perfilSchema),
    defaultValues: {
      apelido: user?.apelido ?? '',
      email: user?.email ?? '',
    },
  });

  useEffect(() => {
    if (!user?.id_usuario) return;
    usuariosApi
      .getById(user.id_usuario)
      .then((fresh) => {
        updateLocalUser(fresh);
        reset({ apelido: fresh.apelido, email: fresh.email });
      })
      .catch(() => {
        // fallback to cached user
      });
  }, [user?.id_usuario, reset, updateLocalUser]);

  const onSubmit = async (values: PerfilFormValues) => {
    if (!user) return;
    try {
      await usuariosApi.update(user.id_usuario, values);
      const updated = { ...user, ...values };
      updateLocalUser(updated);
      reset(values);
      toast.success('Perfil atualizado com sucesso!');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Não foi possível atualizar o perfil.'));
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Meu Perfil</h1>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          Gerencie suas informações de acesso ao sistema.
        </p>
      </div>

      <section className="jjk-seal-top rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <div className="mb-5 flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
            <UserCircle size={28} weight="duotone" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-base font-semibold text-[var(--color-foreground)]">
                {user?.apelido}
              </p>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-accent)]">
                // PRINCIPAL
              </span>
            </div>
            <p className="font-mono text-xs text-[var(--color-muted-foreground)]">
              ID #{user?.id_usuario} • {user?.email}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            label="Apelido"
            error={errors.apelido?.message}
            {...register('apelido')}
          />
          <Input
            label="E-mail"
            type="email"
            error={errors.email?.message}
            {...register('email')}
          />

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
              <FloppyDisk size={16} aria-hidden="true" />
              Salvar alterações
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
